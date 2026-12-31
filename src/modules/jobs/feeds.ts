import { getKv, setKv } from "../../database/repositories.js";
import { getLogger } from "../../utils/logger.js";

export interface FeedJob {
  id: string;
  title: string;
  company: string;
  location: string | null;
  url: string;
  description: string;
  postedAt: string | null;
  source: string;
  workMode: string | null;
  salaryRange: string | null;
}

export interface FeedFetch {
  (url: string, init?: RequestInit): Promise<Response>;
}

const USER_AGENT = "NEXUS-JobHunt/1.0 (personal local assistant)";

function cacheKey(name: string): string {
  return `job_feed_cache:${name}`;
}

function readCache(name: string, maxAgeMs: number): FeedJob[] | null {
  const raw = getKv(cacheKey(name));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { fetchedAt: string; jobs: FeedJob[] };
    if (Date.now() - new Date(parsed.fetchedAt).getTime() > maxAgeMs) return null;
    return parsed.jobs;
  } catch {
    return null;
  }
}

function writeCache(name: string, jobs: FeedJob[]): void {
  setKv(cacheKey(name), JSON.stringify({ fetchedAt: new Date().toISOString(), jobs }));
}

async function fetchJson(fetcher: FeedFetch, url: string): Promise<unknown> {
  const response = await fetcher(url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error(`Feed ${url} returned ${response.status}`);
  }
  return response.json();
}

export function softwareish(title: string, extra = ""): boolean {
  return /\b(developer|engineer|software|full[-\s]?stack|front[-\s]?end|back[-\s]?end|javascript|typescript|react|node|python|devops|mern|java|kotlin|golang|angular|sde|sre)\b/i.test(
    `${title} ${extra}`
  );
}

export function locationLooksReachable(location: string | null | undefined): boolean {
  const value = (location ?? "").toLowerCase();
  if (!value) return true;
  if (/\b(india|remote|worldwide|anywhere|asia|apac|jaipur|bengaluru|bangalore|hyderabad|pune|delhi|mumbai|chennai|noida|gurgaon|gurugram|kolkata|ahmedabad|chandigarh|kochi|cochin|indore|lucknow|coimbatore)\b/.test(value)) {
    return true;
  }
  return false;
}

async function loadCached(
  name: string,
  maxAgeMs: number,
  loader: () => Promise<FeedJob[]>
): Promise<FeedJob[]> {
  const cached = readCache(name, maxAgeMs);
  if (cached) return cached;
  const jobs = await loader();
  writeCache(name, jobs);
  return jobs;
}

export async function fetchPublicJobFeeds(fetcher: FeedFetch = fetch): Promise<FeedJob[]> {
  const log = getLogger();
  const collected: FeedJob[] = [];

  try {
    const remotive = await loadCached("remotive", 6 * 60 * 60 * 1000, async () => {
      const payload = (await fetchJson(fetcher, "https://remotive.com/api/remote-jobs?category=software-dev&limit=40")) as {
        jobs?: Array<Record<string, unknown>>;
      };
      return (payload.jobs ?? []).map((job) => ({
        id: `remotive:${String(job.id)}`,
        title: String(job.title ?? "Remote role"),
        company: String(job.company_name ?? "Unknown"),
        location: job.candidate_required_location ? String(job.candidate_required_location) : "Remote",
        url: String(job.url ?? ""),
        description: String(job.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 4000),
        postedAt: job.publication_date ? new Date(String(job.publication_date)).toISOString() : null,
        source: "remotive",
        workMode: "remote",
        salaryRange: job.salary ? String(job.salary) : null
      }));
    });
    collected.push(...remotive);
  } catch (error) {
    log.warn({ err: error }, "Remotive feed failed");
  }

  try {
    const jobicy = await loadCached("jobicy", 30 * 60 * 1000, async () => {
      const payload = (await fetchJson(fetcher, "https://jobicy.com/api/jobs?count=40&tag=javascript")) as {
        jobs?: Array<Record<string, unknown>>;
      };
      return (payload.jobs ?? []).map((job) => ({
        id: `jobicy:${String(job.id)}`,
        title: String(job.jobTitle ?? "Remote role"),
        company: String(job.companyName ?? "Unknown"),
        location: job.jobGeo ? String(job.jobGeo) : "Remote",
        url: String(job.url ?? ""),
        description: String(job.jobDescription ?? job.jobExcerpt ?? "").replace(/<[^>]+>/g, " ").slice(0, 4000),
        postedAt: job.pubDate ? new Date(String(job.pubDate)).toISOString() : null,
        source: "jobicy",
        workMode: "remote",
        salaryRange:
          job.salaryMin && job.salaryMax ? `${job.salaryMin}-${job.salaryMax} ${job.salaryCurrency ?? ""}`.trim() : null
      }));
    });
    collected.push(...jobicy);
  } catch (error) {
    log.warn({ err: error }, "Jobicy feed failed");
  }

  try {
    const remoteok = await loadCached("remoteok", 30 * 60 * 1000, async () => {
      const payload = (await fetchJson(fetcher, "https://remoteok.com/api")) as Array<Record<string, unknown>>;
      return payload
        .filter((job) => job.id && job.position)
        .slice(0, 80)
        .map((job) => ({
          id: `remoteok:${String(job.id)}`,
          title: String(job.position ?? "Remote role"),
          company: String(job.company ?? "Unknown"),
          location: job.location ? String(job.location) : "Remote",
          url: String(job.url ?? job.apply_url ?? ""),
          description: String(job.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 4000),
          postedAt: job.date ? new Date(String(job.date)).toISOString() : job.epoch ? new Date(Number(job.epoch) * 1000).toISOString() : null,
          source: "remoteok",
          workMode: "remote",
          salaryRange: job.salary_min && job.salary_max ? `${job.salary_min}-${job.salary_max}` : null
        }));
    });
    collected.push(...remoteok);
  } catch (error) {
    log.warn({ err: error }, "RemoteOK feed failed");
  }

  return collected.filter((job) => job.url && softwareish(job.title, job.description) && locationLooksReachable(job.location));
}
