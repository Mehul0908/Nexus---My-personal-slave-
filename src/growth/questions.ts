export const GROWTH_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export const GROWTH_TRACKS = ["dsa", "system_design"] as const;

export type GrowthDifficulty = (typeof GROWTH_DIFFICULTIES)[number];
export type GrowthTrack = (typeof GROWTH_TRACKS)[number];

export interface GrowthQuestion {
  id: string;
  track: GrowthTrack;
  difficulty: GrowthDifficulty;
  topic: string;
  title: string;
  prompt: string;
  hints: string[];
  checklist: string[];
}

export const DSA_QUESTIONS: GrowthQuestion[] = [
  {
    id: "dsa-easy-pair-sum",
    track: "dsa",
    difficulty: "easy",
    topic: "Arrays",
    title: "Pair with a target sum",
    prompt: "Given an array of integers and a target, return the indices of two numbers that add up to the target. Assume exactly one valid pair exists.",
    hints: ["A hash map can remember numbers you have already seen.", "For each value, check whether target - value is already stored."],
    checklist: ["State the brute-force O(n^2) approach first.", "Explain the hash-map O(n) approach.", "Handle the case where the same index cannot be reused."]
  },
  {
    id: "dsa-easy-valid-brackets",
    track: "dsa",
    difficulty: "easy",
    topic: "Stack",
    title: "Valid brackets",
    prompt: "Given a string of brackets, decide whether every opening bracket is closed by the same type in the correct order.",
    hints: ["A stack matches the most recent opening bracket.", "Reject the string if a closer appears with no matching opener."],
    checklist: ["List the matching pairs.", "Walk through one valid and one invalid example.", "State the time and space complexity."]
  },
  {
    id: "dsa-easy-best-trade",
    track: "dsa",
    difficulty: "easy",
    topic: "Arrays",
    title: "Best single trade",
    prompt: "You are given daily prices. Buy once and sell once later. Return the maximum profit, or 0 if no profit is possible.",
    hints: ["Track the lowest price seen so far.", "At each day, compute the profit if you sold today."],
    checklist: ["Explain why you never sell before you buy.", "Show the running minimum.", "Give the complexity."]
  },
  {
    id: "dsa-easy-binary-search",
    track: "dsa",
    difficulty: "easy",
    topic: "Search",
    title: "Find a value in a sorted array",
    prompt: "Implement binary search on a sorted array of integers. Return the index of the target, or -1 if it is missing.",
    hints: ["Keep a low and high pointer.", "Compare the middle value with the target and discard half the range."],
    checklist: ["Write the loop invariant.", "Avoid overflow in the midpoint calculation.", "Cover empty array and missing target."]
  },
  {
    id: "dsa-easy-max-subarray",
    track: "dsa",
    difficulty: "easy",
    topic: "Arrays",
    title: "Maximum subarray sum",
    prompt: "Find the contiguous subarray with the largest sum and return that sum.",
    hints: ["At each index, decide whether to extend the current subarray or start fresh.", "A negative running sum should be dropped."],
    checklist: ["Explain Kadane's idea in one sentence.", "Handle an all-negative array.", "State complexity."]
  },
  {
    id: "dsa-easy-climb-stairs",
    track: "dsa",
    difficulty: "easy",
    topic: "Dynamic programming",
    title: "Climbing stairs",
    prompt: "You can climb 1 or 2 steps at a time. How many distinct ways can you reach step n?",
    hints: ["The last move was either a 1-step or a 2-step.", "This is the Fibonacci recurrence."],
    checklist: ["Write the recurrence.", "Give base cases for n = 1 and n = 2.", "Show an O(1) space version."]
  },
  {
    id: "dsa-easy-reverse-list",
    track: "dsa",
    difficulty: "easy",
    topic: "Linked list",
    title: "Reverse a linked list",
    prompt: "Reverse a singly linked list and return the new head.",
    hints: ["Keep previous, current, and next pointers.", "Rewire current.next to previous."],
    checklist: ["Draw the pointer updates.", "Handle empty and single-node lists.", "Mention the recursive alternative."]
  },
  {
    id: "dsa-easy-palindrome",
    track: "dsa",
    difficulty: "easy",
    topic: "Strings",
    title: "Valid palindrome",
    prompt: "Decide whether a string is a palindrome after ignoring punctuation, spaces, and letter case.",
    hints: ["Use two pointers from both ends.", "Skip characters that are not letters or digits."],
    checklist: ["Define the cleaned comparison.", "Walk through one mixed-case example.", "State complexity."]
  },
  {
    id: "dsa-easy-first-unique",
    track: "dsa",
    difficulty: "easy",
    topic: "Hashing",
    title: "First unique character",
    prompt: "Return the index of the first character that appears only once in a string, or -1 if none exists.",
    hints: ["Count frequencies first.", "Scan again to find the first character with count 1."],
    checklist: ["Explain the two-pass approach.", "Discuss a one-pass alternative with an ordered map.", "State complexity."]
  },
  {
    id: "dsa-easy-invert-tree",
    track: "dsa",
    difficulty: "easy",
    topic: "Trees",
    title: "Invert a binary tree",
    prompt: "Swap the left and right children of every node in a binary tree.",
    hints: ["Recursion or BFS both work.", "Swap children, then invert each subtree."],
    checklist: ["Show the recursive steps.", "Mention an iterative queue version.", "Handle an empty tree."]
  },
  {
    id: "dsa-medium-three-sum",
    track: "dsa",
    difficulty: "medium",
    topic: "Two pointers",
    title: "Triplets that sum to zero",
    prompt: "Given an integer array, return all unique triplets that sum to 0.",
    hints: ["Sort first.", "Fix one number, then use two pointers for the remaining pair.", "Skip duplicates."],
    checklist: ["Explain why sorting helps.", "Show how duplicates are skipped.", "State complexity."]
  },
  {
    id: "dsa-medium-longest-unique",
    track: "dsa",
    difficulty: "medium",
    topic: "Sliding window",
    title: "Longest substring without repeating characters",
    prompt: "Return the length of the longest substring that contains no repeated characters.",
    hints: ["Keep a window and a set or last-seen map.", "Move the left edge when a repeat appears."],
    checklist: ["Describe the window invariant.", "Walk through one repeating example.", "State complexity."]
  },
  {
    id: "dsa-medium-coin-change",
    track: "dsa",
    difficulty: "medium",
    topic: "Dynamic programming",
    title: "Coin change",
    prompt: "Given coin values and an amount, return the fewest coins needed to make that amount, or -1 if it is impossible.",
    hints: ["dp[x] is the best answer for amount x.", "Try every coin as the last coin used."],
    checklist: ["Write the recurrence.", "Initialize the DP table.", "Explain the impossible case."]
  },
  {
    id: "dsa-medium-islands",
    track: "dsa",
    difficulty: "medium",
    topic: "Graphs",
    title: "Number of islands",
    prompt: "A grid contains land and water. Count the islands formed by 4-directionally connected land cells.",
    hints: ["Flood-fill each unvisited land cell.", "DFS or BFS both work."],
    checklist: ["Define connectivity.", "Show how visited cells are marked.", "State complexity in terms of rows and columns."]
  },
  {
    id: "dsa-medium-course-order",
    track: "dsa",
    difficulty: "medium",
    topic: "Graphs",
    title: "Course schedule",
    prompt: "Courses have prerequisites. Decide whether you can finish every course.",
    hints: ["Model courses as a directed graph.", "A cycle means the schedule is impossible."],
    checklist: ["Explain topological sort or DFS cycle detection.", "Give one possible and one impossible example.", "State complexity."]
  },
  {
    id: "dsa-medium-lru",
    track: "dsa",
    difficulty: "medium",
    topic: "Design",
    title: "LRU cache",
    prompt: "Design a cache with get and put in O(1) time. When capacity is exceeded, evict the least recently used item.",
    hints: ["Combine a hash map with a doubly linked list.", "Move a key to the front on every access."],
    checklist: ["Describe the two data structures.", "Explain get and put.", "Show eviction."]
  },
  {
    id: "dsa-medium-group-anagrams",
    track: "dsa",
    difficulty: "medium",
    topic: "Hashing",
    title: "Group anagrams",
    prompt: "Group strings that are anagrams of each other.",
    hints: ["Anagrams share the same sorted characters or character counts.", "Use that signature as a map key."],
    checklist: ["Choose a grouping key.", "Handle empty strings.", "State complexity."]
  },
  {
    id: "dsa-medium-product-except-self",
    track: "dsa",
    difficulty: "medium",
    topic: "Arrays",
    title: "Product of array except self",
    prompt: "Return an array where each index holds the product of every other number. Do this without division.",
    hints: ["Compute prefix products and suffix products.", "The answer at i is prefix[i] * suffix[i]."],
    checklist: ["Explain the prefix/suffix idea.", "Show an O(1) extra space version besides the output.", "Handle zeros."]
  },
  {
    id: "dsa-medium-daily-temps",
    track: "dsa",
    difficulty: "medium",
    topic: "Stack",
    title: "Days until a warmer temperature",
    prompt: "For each day, return how many days you must wait for a warmer temperature. Use 0 if none exists.",
    hints: ["Keep a monotonic decreasing stack of indices.", "When a warmer day appears, resolve earlier colder days."],
    checklist: ["Explain the stack invariant.", "Walk through a short example.", "State complexity."]
  },
  {
    id: "dsa-medium-kth-largest",
    track: "dsa",
    difficulty: "medium",
    topic: "Heap",
    title: "Kth largest element",
    prompt: "Find the kth largest element in an unsorted array.",
    hints: ["A min-heap of size k works.", "Quickselect is another common approach."],
    checklist: ["Compare heap vs sorting.", "Explain the heap size invariant.", "State complexity."]
  },
  {
    id: "dsa-hard-trap-rain",
    track: "dsa",
    difficulty: "hard",
    topic: "Two pointers",
    title: "Trapping rain water",
    prompt: "Given elevation heights, compute how much rain water can be trapped after raining.",
    hints: ["Water at an index depends on the min of the max walls on both sides.", "Two pointers can track leftMax and rightMax."],
    checklist: ["Explain the water formula.", "Show the two-pointer movement.", "State complexity."]
  },
  {
    id: "dsa-hard-median-sorted",
    track: "dsa",
    difficulty: "hard",
    topic: "Search",
    title: "Median of two sorted arrays",
    prompt: "Find the median of two sorted arrays in logarithmic time relative to the smaller array.",
    hints: ["Binary search a partition so the left halves have the same total size as the right halves.", "Check the boundary values around the partition."],
    checklist: ["Define a valid partition.", "Handle odd and even total lengths.", "State complexity."]
  },
  {
    id: "dsa-hard-word-ladder",
    track: "dsa",
    difficulty: "hard",
    topic: "Graphs",
    title: "Word ladder",
    prompt: "Transform a begin word into an end word by changing one letter at a time. Each intermediate word must exist in a dictionary. Return the shortest transformation length.",
    hints: ["Treat words as graph nodes.", "BFS finds the shortest path."],
    checklist: ["Describe neighbor generation.", "Explain why BFS is required.", "Handle the missing end-word case."]
  },
  {
    id: "dsa-hard-serialize-tree",
    track: "dsa",
    difficulty: "hard",
    topic: "Trees",
    title: "Serialize and deserialize a binary tree",
    prompt: "Design functions that convert a binary tree to a string and rebuild the same tree from that string.",
    hints: ["Preorder with null markers is enough to rebuild the tree.", "A queue can consume the tokens during deserialize."],
    checklist: ["Define the string format.", "Show serialize on a small tree.", "Show deserialize recovering the same shape."]
  },
  {
    id: "dsa-hard-merge-k-lists",
    track: "dsa",
    difficulty: "hard",
    topic: "Heap",
    title: "Merge k sorted lists",
    prompt: "Merge k sorted linked lists into one sorted list.",
    hints: ["A min-heap of current heads gives the next smallest node.", "Divide and conquer merge is another option."],
    checklist: ["Compare heap vs pairwise merge.", "Handle empty lists.", "State complexity."]
  },
  {
    id: "dsa-hard-edit-distance",
    track: "dsa",
    difficulty: "hard",
    topic: "Dynamic programming",
    title: "Edit distance",
    prompt: "Return the minimum number of insert, delete, or replace operations needed to convert one string into another.",
    hints: ["dp[i][j] is the distance between the first i and first j characters.", "If characters match, copy the diagonal value."],
    checklist: ["Write the recurrence.", "Fill base cases for empty prefixes.", "State complexity."]
  },
  {
    id: "dsa-hard-window-max",
    track: "dsa",
    difficulty: "hard",
    topic: "Deque",
    title: "Sliding window maximum",
    prompt: "Given an array and window size k, return the maximum value in every window.",
    hints: ["Keep a deque of useful indices in decreasing value order.", "Drop indices that leave the window."],
    checklist: ["Explain why a deque is needed.", "Walk through one window move.", "State complexity."]
  },
  {
    id: "dsa-hard-alien-order",
    track: "dsa",
    difficulty: "hard",
    topic: "Graphs",
    title: "Alien dictionary order",
    prompt: "Given a list of words sorted in an unknown alphabet, recover one valid character order.",
    hints: ["Compare adjacent words to extract precedence edges.", "Topologically sort the character graph."],
    checklist: ["Show how edges are extracted.", "Detect invalid input such as a longer prefix appearing first.", "Return one valid order."]
  }
];

export const SYSTEM_DESIGN_QUESTIONS: GrowthQuestion[] = [
  {
    id: "sd-easy-url-shortener",
    track: "system_design",
    difficulty: "easy",
    topic: "Web services",
    title: "Design a URL shortener",
    prompt: "Design a service that turns a long URL into a short code and redirects users back to the original URL.",
    hints: ["Separate write path (create) from read path (redirect).", "Think about unique IDs, collisions, and cache for hot links."],
    checklist: ["List functional requirements.", "Sketch API, storage, and redirect flow.", "Discuss scale, cache, and analytics."]
  },
  {
    id: "sd-easy-pastebin",
    track: "system_design",
    difficulty: "easy",
    topic: "Storage",
    title: "Design a pastebin",
    prompt: "Design a service where users upload text, get a shareable link, and optionally expire the paste.",
    hints: ["Store metadata in a database and large text in object storage.", "Expiry can be lazy or cleaned by a worker."],
    checklist: ["Define create and read APIs.", "Choose storage for text vs metadata.", "Cover expiry and abuse limits."]
  },
  {
    id: "sd-easy-rate-limiter",
    track: "system_design",
    difficulty: "easy",
    topic: "Reliability",
    title: "Design an API rate limiter",
    prompt: "Design a rate limiter that allows N requests per user per minute and rejects extras.",
    hints: ["Token bucket and sliding window are common choices.", "Decide whether counters live in memory or Redis."],
    checklist: ["Pick an algorithm and explain it.", "Place the limiter in the request path.", "Discuss distributed counters."]
  },
  {
    id: "sd-easy-id-generator",
    track: "system_design",
    difficulty: "easy",
    topic: "Distributed systems",
    title: "Design a unique ID generator",
    prompt: "Design a service that generates unique IDs across many machines without a single database bottleneck.",
    hints: ["Snowflake-style IDs combine timestamp, machine id, and sequence.", "UUIDs are simpler but less sortable."],
    checklist: ["State uniqueness and ordering needs.", "Compare UUID vs sequenced IDs.", "Discuss clock skew."]
  },
  {
    id: "sd-easy-notification-inbox",
    track: "system_design",
    difficulty: "easy",
    topic: "Product systems",
    title: "Design an in-app notification inbox",
    prompt: "Design notifications for a product: create, list unread, and mark as read.",
    hints: ["Store per-user notification rows.", "Unread count can be cached."],
    checklist: ["Define the data model.", "Cover list pagination.", "Discuss fan-out for many users."]
  },
  {
    id: "sd-easy-todo-sync",
    track: "system_design",
    difficulty: "easy",
    topic: "Client sync",
    title: "Design a personal task list with sync",
    prompt: "Design a task app that works on phone and laptop and keeps tasks in sync.",
    hints: ["Each task needs an id, updated timestamp, and deleted flag.", "Conflict handling matters when both devices edit offline."],
    checklist: ["Define the sync API.", "Explain conflict resolution.", "Cover offline edits."]
  },
  {
    id: "sd-medium-news-feed",
    track: "system_design",
    difficulty: "medium",
    topic: "Social",
    title: "Design a news feed",
    prompt: "Design a home feed that shows recent posts from people a user follows.",
    hints: ["Fan-out on write is fast for readers but expensive for celebrities.", "Fan-out on read is cheaper to write but slower to read."],
    checklist: ["Choose fan-out strategy.", "Cover ranking vs recency.", "Discuss cache and pagination."]
  },
  {
    id: "sd-medium-chat",
    track: "system_design",
    difficulty: "medium",
    topic: "Realtime",
    title: "Design 1:1 chat",
    prompt: "Design one-to-one chat with online status, message history, and delivery receipts.",
    hints: ["WebSockets handle live delivery.", "Persist messages so history survives reconnects."],
    checklist: ["Sketch send and receive flow.", "Cover offline delivery.", "Discuss ordering and receipts."]
  },
  {
    id: "sd-medium-ride-match",
    track: "system_design",
    difficulty: "medium",
    topic: "Marketplace",
    title: "Design ride matching",
    prompt: "Design a service that matches riders with nearby drivers and tracks trip state.",
    hints: ["Location updates are high volume.", "Matching needs geo indexing, not a full table scan."],
    checklist: ["Define rider and driver flows.", "Choose a geo index.", "Cover trip state and failures."]
  },
  {
    id: "sd-medium-video-upload",
    track: "system_design",
    difficulty: "medium",
    topic: "Media",
    title: "Design video upload and playback",
    prompt: "Design a system where users upload videos and later stream them on different devices.",
    hints: ["Upload to object storage, then transcode asynchronously.", "Playback uses a CDN and adaptive bitrate."],
    checklist: ["Separate upload, processing, and playback.", "Explain transcoding jobs.", "Cover CDN and failure retries."]
  },
  {
    id: "sd-medium-autocomplete",
    track: "system_design",
    difficulty: "medium",
    topic: "Search",
    title: "Design search autocomplete",
    prompt: "Design typeahead suggestions that return popular completions as the user types.",
    hints: ["A trie or precomputed prefix map can serve suggestions.", "Cache hot prefixes at the edge."],
    checklist: ["Define latency goals.", "Choose the suggestion data structure.", "Cover ranking and updates."]
  },
  {
    id: "sd-medium-hotel-booking",
    track: "system_design",
    difficulty: "medium",
    topic: "Transactions",
    title: "Design hotel booking",
    prompt: "Design a booking flow that searches availability and reserves a room without double booking.",
    hints: ["Inventory must be locked or reserved during checkout.", "Idempotent payment and booking confirmation matter."],
    checklist: ["Model rooms and dates.", "Prevent double booking.", "Cover payment failure."]
  },
  {
    id: "sd-medium-metrics",
    track: "system_design",
    difficulty: "medium",
    topic: "Observability",
    title: "Design a metrics dashboard",
    prompt: "Design a system that ingests service metrics and shows charts for the last hour and last 30 days.",
    hints: ["Write path is high volume.", "Downsample old data to keep storage manageable."],
    checklist: ["Define ingest and query APIs.", "Choose retention and rollups.", "Cover alerting."]
  },
  {
    id: "sd-hard-distributed-cache",
    track: "system_design",
    difficulty: "hard",
    topic: "Infrastructure",
    title: "Design a distributed cache",
    prompt: "Design a cache cluster that shards keys across nodes, survives node failure, and stays consistent enough for product reads.",
    hints: ["Consistent hashing reduces remapping when nodes change.", "Replication improves availability."],
    checklist: ["Explain sharding.", "Cover eviction and replication.", "Discuss hotspot keys."]
  },
  {
    id: "sd-hard-payments",
    track: "system_design",
    difficulty: "hard",
    topic: "Finance",
    title: "Design a payment ledger",
    prompt: "Design a payment system that charges a user, records the ledger, and never double-charges on retries.",
    hints: ["Use idempotency keys.", "Keep an append-only ledger of money movement."],
    checklist: ["Define payment states.", "Explain idempotency.", "Cover reconciliation and refunds."]
  },
  {
    id: "sd-hard-file-sync",
    track: "system_design",
    difficulty: "hard",
    topic: "Storage",
    title: "Design multi-device file sync",
    prompt: "Design a Dropbox-like system that syncs files across devices and handles offline edits.",
    hints: ["Split files into chunks.", "Metadata service tracks versions and conflicts."],
    checklist: ["Describe upload and download.", "Handle conflicts.", "Cover sharing and permissions."]
  },
  {
    id: "sd-hard-global-chat",
    track: "system_design",
    difficulty: "hard",
    topic: "Realtime",
    title: "Design multi-region chat",
    prompt: "Design chat for users in different regions with low latency and durable history.",
    hints: ["Keep connections close to users.", "Replicate messages across regions with clear ordering rules."],
    checklist: ["Place gateways and storage.", "Define message ordering.", "Cover region failure."]
  },
  {
    id: "sd-hard-ad-clicks",
    track: "system_design",
    difficulty: "hard",
    topic: "Streaming",
    title: "Design ad click aggregation",
    prompt: "Design a pipeline that counts ad clicks in near real time and serves advertiser reports.",
    hints: ["Ingest through a queue or log.", "Aggregate in windows, then store queryable rollups."],
    checklist: ["Separate ingest from reporting.", "Handle late events.", "Cover exact vs approximate counts."]
  },
  {
    id: "sd-hard-search-index",
    track: "system_design",
    difficulty: "hard",
    topic: "Search",
    title: "Design a document search index",
    prompt: "Design search over millions of documents with ranking, filters, and near-real-time updates.",
    hints: ["An inverted index maps terms to documents.", "Updates can go through a write-ahead log and periodic merges."],
    checklist: ["Describe indexing.", "Explain query and ranking.", "Cover freshness and scale."]
  }
];

export function questionsFor(track: GrowthTrack, difficulty?: GrowthDifficulty): GrowthQuestion[] {
  const bank = track === "dsa" ? DSA_QUESTIONS : SYSTEM_DESIGN_QUESTIONS;
  return difficulty ? bank.filter((question) => question.difficulty === difficulty) : bank;
}

export function getGrowthQuestion(id: string): GrowthQuestion | undefined {
  return [...DSA_QUESTIONS, ...SYSTEM_DESIGN_QUESTIONS].find((question) => question.id === id);
}

export function isGrowthDifficulty(value: string): value is GrowthDifficulty {
  return (GROWTH_DIFFICULTIES as readonly string[]).includes(value);
}

export function isGrowthTrack(value: string): value is GrowthTrack {
  return (GROWTH_TRACKS as readonly string[]).includes(value);
}
