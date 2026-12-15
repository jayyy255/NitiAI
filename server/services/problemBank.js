// Ready-made problems used when AI generation fails. Each one has a reference solution, and
// tests/problemService.test.js runs every solution against its tests on Piston.
// Keep in sync with MOCK_INTERVIEW/backend/services/problemBank.js (identical copy).
const p = (name, type) => ({ name, type });

module.exports = [
    {
        title: "Pair With Target Sum", difficulty: "Easy", topics: ["arrays", "hash map"],
        description: "You are given a list of integers nums and an integer target. Return the indices of the two different elements that add up to target, smaller index first. Exactly one such pair exists.\n\nConstraints: 2 <= nums.length <= 10^4.",
        functionName: "pairWithSum", params: [p("nums", "int[]"), p("target", "int")], returnType: "int[]",
        tests: [{ args: [[2, 7, 11, 15], 9], expected: [0, 1] }, { args: [[3, 2, 4], 6], expected: [1, 2] }, { args: [[3, 3], 6], expected: [0, 1] }, { args: [[-4, 1, 9, 4], 0], expected: [0, 3] }],
        solution: "def pairWithSum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i",
    },
    {
        title: "Balanced Brackets", difficulty: "Easy", topics: ["strings", "stack"],
        description: "Given a string s containing only the characters ()[]{}, return true if every bracket is closed by the same type in the correct order, otherwise false. An empty string is balanced.\n\nConstraints: 0 <= s.length <= 10^4.",
        functionName: "isBalanced", params: [p("s", "string")], returnType: "bool",
        tests: [{ args: ["()[]{}"], expected: true }, { args: ["(]"], expected: false }, { args: ["([{}])"], expected: true }, { args: ["(("], expected: false }, { args: [""], expected: true }],
        solution: "def isBalanced(s):\n    pairs = {')': '(', ']': '[', '}': '{'}\n    st = []\n    for c in s:\n        if c in pairs:\n            if not st or st.pop() != pairs[c]: return False\n        else: st.append(c)\n    return not st",
    },
    {
        title: "First Unrepeated Character", difficulty: "Easy", topics: ["strings", "hash map"],
        description: "Given a string s of lowercase letters, return the index of the first character that appears exactly once. Return -1 if there is none.\n\nConstraints: 1 <= s.length <= 10^5.",
        functionName: "firstUnique", params: [p("s", "string")], returnType: "int",
        tests: [{ args: ["swiss"], expected: 1 }, { args: ["level"], expected: 2 }, { args: ["aabb"], expected: -1 }, { args: ["z"], expected: 0 }],
        solution: "def firstUnique(s):\n    for i, c in enumerate(s):\n        if s.count(c) == 1: return i\n    return -1",
    },
    {
        title: "Best Day to Sell", difficulty: "Easy", topics: ["arrays", "greedy"],
        description: "prices[i] is the price of a stock on day i. Buy on one day and sell on a later day. Return the largest profit you can make, or 0 if no profit is possible.\n\nConstraints: 1 <= prices.length <= 10^5.",
        functionName: "bestProfit", params: [p("prices", "int[]")], returnType: "int",
        tests: [{ args: [[7, 1, 5, 3, 6, 4]], expected: 5 }, { args: [[7, 6, 4, 3, 1]], expected: 0 }, { args: [[2, 9, 1, 5]], expected: 7 }, { args: [[4]], expected: 0 }],
        solution: "def bestProfit(prices):\n    low, best = prices[0], 0\n    for x in prices:\n        low = min(low, x)\n        best = max(best, x - low)\n    return best",
    },
    {
        title: "Longest Run Without Repeats", difficulty: "Medium", topics: ["strings", "sliding window"],
        description: "Given a string s, return the length of the longest substring that contains no repeated character.\n\nConstraints: 0 <= s.length <= 5 * 10^4.",
        functionName: "longestUnique", params: [p("s", "string")], returnType: "int",
        tests: [{ args: ["abcabcbb"], expected: 3 }, { args: ["bbbbb"], expected: 1 }, { args: ["pwwkew"], expected: 3 }, { args: [""], expected: 0 }, { args: ["dvdf"], expected: 3 }],
        solution: "def longestUnique(s):\n    last, start, best = {}, 0, 0\n    for i, c in enumerate(s):\n        if last.get(c, -1) >= start: start = last[c] + 1\n        last[c] = i\n        best = max(best, i - start + 1)\n    return best",
    },
    {
        title: "Merge Overlapping Meetings", difficulty: "Medium", topics: ["arrays", "sorting", "intervals"],
        description: "Each meeting is a pair [start, end]. Merge all meetings that overlap or touch, and return the merged list sorted by start time.\n\nConstraints: 1 <= meetings.length <= 10^4.",
        functionName: "mergeMeetings", params: [p("meetings", "int[][]")], returnType: "int[][]",
        tests: [{ args: [[[1, 3], [2, 6], [8, 10], [15, 18]]], expected: [[1, 6], [8, 10], [15, 18]] }, { args: [[[1, 4], [4, 5]]], expected: [[1, 5]] }, { args: [[[6, 7], [1, 2]]], expected: [[1, 2], [6, 7]] }, { args: [[[1, 10], [2, 3]]], expected: [[1, 10]] }],
        solution: "def mergeMeetings(meetings):\n    out = []\n    for a, b in sorted(meetings):\n        if out and a <= out[-1][1]: out[-1][1] = max(out[-1][1], b)\n        else: out.append([a, b])\n    return out",
    },
    {
        title: "LRU Cache Simulation", difficulty: "Medium", topics: ["system design", "hash map", "caching"],
        description: "Simulate a least-recently-used cache that holds at most capacity keys. Each operation is either [1, key, value] to store a value, or [2, key] to read one. Reading or storing a key makes it the most recently used; when the cache is full, storing a new key removes the least recently used one. Return the result of every read in order, using -1 when the key is missing.\n\nConstraints: 1 <= capacity <= 3000.",
        functionName: "simulateLRU", params: [p("capacity", "int"), p("operations", "int[][]")], returnType: "int[]",
        tests: [{ args: [2, [[1, 1, 1], [1, 2, 2], [2, 1], [1, 3, 3], [2, 2], [2, 3]]], expected: [1, -1, 3] }, { args: [1, [[1, 5, 9], [2, 5], [1, 6, 8], [2, 5], [2, 6]]], expected: [9, -1, 8] }, { args: [2, [[2, 4]]], expected: [-1] }],
        solution: "from collections import OrderedDict\ndef simulateLRU(capacity, operations):\n    c, out = OrderedDict(), []\n    for op in operations:\n        if op[0] == 2:\n            if op[1] in c: c.move_to_end(op[1])\n            out.append(c.get(op[1], -1))\n        else:\n            c[op[1]] = op[2]; c.move_to_end(op[1])\n            if len(c) > capacity: c.popitem(last=False)\n    return out",
    },
    {
        title: "Sliding Window Rate Limiter", difficulty: "Medium", topics: ["system design", "queue", "rate limiting"],
        description: "A service allows at most limit accepted requests in any window of windowMs milliseconds. times lists request times in increasing order. A request at time t is accepted if fewer than limit accepted requests happened after t - windowMs. Return a list saying whether each request is accepted.\n\nConstraints: 1 <= limit <= 1000.",
        functionName: "allowRequests", params: [p("limit", "int"), p("windowMs", "int"), p("times", "int[]")], returnType: "bool[]",
        tests: [{ args: [2, 1000, [0, 100, 200, 1000, 1100]], expected: [true, true, false, true, true] }, { args: [1, 500, [0, 499, 500]], expected: [true, false, true] }, { args: [3, 10, [1, 2, 3]], expected: [true, true, true] }],
        solution: "from collections import deque\ndef allowRequests(limit, windowMs, times):\n    q, out = deque(), []\n    for t in times:\n        while q and q[0] <= t - windowMs: q.popleft()\n        ok = len(q) < limit\n        if ok: q.append(t)\n        out.append(ok)\n    return out",
    },
    {
        title: "Count Islands", difficulty: "Medium", topics: ["graphs", "matrix", "bfs"],
        description: "grid contains 1 for land and 0 for water. Land cells that touch horizontally or vertically belong to the same island. Return the number of islands.\n\nConstraints: 1 <= rows, columns <= 300.",
        functionName: "countIslands", params: [p("grid", "int[][]")], returnType: "int",
        tests: [{ args: [[[1, 1, 0], [0, 0, 0], [0, 1, 1]]], expected: 2 }, { args: [[[1, 0, 1], [0, 1, 0], [1, 0, 1]]], expected: 5 }, { args: [[[0]]], expected: 0 }, { args: [[[1, 1], [1, 1]]], expected: 1 }],
        solution: "def countIslands(grid):\n    n = 0\n    for r in range(len(grid)):\n        for c in range(len(grid[0])):\n            if grid[r][c]:\n                n += 1; st = [(r, c)]\n                while st:\n                    a, b = st.pop()\n                    if 0 <= a < len(grid) and 0 <= b < len(grid[0]) and grid[a][b]:\n                        grid[a][b] = 0\n                        st += [(a+1, b), (a-1, b), (a, b+1), (a, b-1)]\n    return n",
    },
    {
        title: "Trapped Rain Water", difficulty: "Hard", topics: ["arrays", "two pointers"],
        description: "height[i] is the height of a bar of width 1. Return how many units of water stay trapped between the bars after it rains.\n\nConstraints: 1 <= height.length <= 2 * 10^4.",
        functionName: "trappedWater", params: [p("height", "int[]")], returnType: "int",
        tests: [{ args: [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], expected: 6 }, { args: [[4, 2, 0, 3, 2, 5]], expected: 9 }, { args: [[1, 2, 3]], expected: 0 }, { args: [[5]], expected: 0 }],
        solution: "def trappedWater(height):\n    l, r, a, b, w = 0, len(height) - 1, 0, 0, 0\n    while l < r:\n        if height[l] < height[r]:\n            a = max(a, height[l]); w += a - height[l]; l += 1\n        else:\n            b = max(b, height[r]); w += b - height[r]; r -= 1\n    return w",
    },
    {
        title: "Edit Distance", difficulty: "Hard", topics: ["strings", "dynamic programming"],
        description: "Return the smallest number of single-character insertions, deletions or replacements needed to turn word1 into word2.\n\nConstraints: 0 <= word1.length, word2.length <= 500.",
        functionName: "editDistance", params: [p("word1", "string"), p("word2", "string")], returnType: "int",
        tests: [{ args: ["horse", "ros"], expected: 3 }, { args: ["intention", "execution"], expected: 5 }, { args: ["", "abc"], expected: 3 }, { args: ["same", "same"], expected: 0 }],
        solution: "def editDistance(word1, word2):\n    d = list(range(len(word2) + 1))\n    for i, a in enumerate(word1, 1):\n        prev, d[0] = d[0], i\n        for j, b in enumerate(word2, 1):\n            prev, d[j] = d[j], min(d[j] + 1, d[j-1] + 1, prev + (a != b))\n    return d[-1]",
    },
    {
        title: "Course Order", difficulty: "Hard", topics: ["graphs", "topological sort"],
        description: "There are n courses numbered 0 to n-1. Each pair [a, b] in needs means course b must be taken before course a. Return the order in which to take all courses, always choosing the smallest available course number first. Return an empty list if it is impossible.\n\nConstraints: 1 <= n <= 2000.",
        functionName: "courseOrder", params: [p("n", "int"), p("needs", "int[][]")], returnType: "int[]",
        tests: [{ args: [4, [[1, 0], [2, 0], [3, 1], [3, 2]]], expected: [0, 1, 2, 3] }, { args: [2, [[0, 1], [1, 0]]], expected: [] }, { args: [3, []], expected: [0, 1, 2] }, { args: [3, [[0, 2]]], expected: [1, 2, 0] }],
        solution: "import heapq\ndef courseOrder(n, needs):\n    g, d = [[] for _ in range(n)], [0] * n\n    for a, b in needs: g[b].append(a); d[a] += 1\n    h, out = [i for i in range(n) if not d[i]], []\n    while h:\n        x = heapq.heappop(h); out.append(x)\n        for y in g[x]:\n            d[y] -= 1\n            if not d[y]: heapq.heappush(h, y)\n    return out if len(out) == n else []",
    },
];
