export interface ParsedJobAlert {
  id: string;
  title: string;
  company: string;
  location: string | null;
  url: string;
  source: string;
}

const LINKEDIN_JOB =
  /(?:^|\n)\s*([^\n]{3,140})\n([^\n]{2,100})\n([^\n]{2,100})\n(?:Apply[^\n]*\n)?View job:\s*(https?:\/\/[^\s]+)/gi;

export function cleanJobUrl(raw: string): string {
  const trimmed = raw.trim().replace(/[)\].,]+$/, "");
  const linkedIn = trimmed.match(/linkedin\.com\/(?:comm\/)?jobs\/view\/(\d+)/i);
  if (linkedIn?.[1]) {
    return `https://www.linkedin.com/jobs/view/${linkedIn[1]}/`;
  }
  try {
    const url = new URL(trimmed);
    url.hash = "";
    return url.toString();
  } catch {
    return trimmed;
  }
}

export function jobIdFromUrl(url: string, fallback: string): string {
  const linkedIn = url.match(/linkedin\.com\/jobs\/view\/(\d+)/i);
  if (linkedIn?.[1]) return `linkedin:${linkedIn[1]}`;
  const naukri = url.match(/naukri\.com\/job-listings-[^/?#]*?(\d{6,})/i);
  if (naukri?.[1]) return `naukri:${naukri[1]}`;
  return fallback;
}

function uniqueJobs(jobs: ParsedJobAlert[]): ParsedJobAlert[] {
  const seen = new Set<string>();
  const unique: ParsedJobAlert[] = [];
  for (const job of jobs) {
    const key = job.url || job.id;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(job);
  }
  return unique;
}

export function parseLinkedInAlert(body: string): ParsedJobAlert[] {
  const jobs: ParsedJobAlert[] = [];
  const text = body.replace(/\r/g, "");
  for (const match of text.matchAll(LINKEDIN_JOB)) {
    const title = match[1]?.trim() ?? "";
    const company = match[2]?.trim() ?? "";
    const location = match[3]?.trim() ?? "";
    const url = cleanJobUrl(match[4] ?? "");
    if (!title || !company || !url.includes("linkedin.com/jobs/view/")) continue;
    if (/^(your job alert|manage alerts|hi\b)/i.test(title)) continue;
    jobs.push({
      id: jobIdFromUrl(url, `linkedin:${title}:${company}`),
      title,
      company,
      location: location || null,
      url,
      source: "linkedin-alert"
    });
  }
  return uniqueJobs(jobs);
}

export function parseGenericJobLinks(body: string, source: string): ParsedJobAlert[] {
  const jobs: ParsedJobAlert[] = [];
  const urlPattern =
    /https?:\/\/(?:www\.)?(?:naukri\.com\/job-listings-[^\s]+|indeed\.com\/[^\s]*job[^\s]*|internshala\.com\/[^\s]+)/gi;
  for (const match of body.matchAll(urlPattern)) {
    const url = cleanJobUrl(match[0] ?? "");
    jobs.push({
      id: jobIdFromUrl(url, `${source}:${url}`),
      title: "Job opening",
      company: source,
      location: null,
      url,
      source
    });
  }
  return uniqueJobs(jobs);
}

export function parseJobAlertEmail(input: {
  sender: string;
  senderEmail?: string | null;
  subject: string;
  body: string;
}): ParsedJobAlert[] {
  const sender = `${input.sender} ${input.senderEmail ?? ""}`.toLowerCase();
  const body = input.body || "";
  if (sender.includes("linkedin")) {
    const parsed = parseLinkedInAlert(body);
    if (parsed.length > 0) return parsed;
  }
  if (sender.includes("naukri")) {
    const parsed = parseGenericJobLinks(body, "naukri-alert");
    if (parsed.length > 0) {
      return parsed.map((job, index) => ({
        ...job,
        title: index === 0 ? input.subject.replace(/\s+-\s+naukri.*$/i, "").trim() || job.title : job.title
      }));
    }
  }
  const generic = parseGenericJobLinks(body, "job-alert");
  if (generic.length > 0) return generic;
  return [];
}
