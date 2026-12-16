/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep development artifacts in .next/dev so a running `next dev` server
  // cannot read partially replaced production chunks from a concurrent build.
  // This prevents missing vendor-chunk errors such as lucide-react.js.
  isolatedDevBuild: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  serverExternalPackages: [],
  // These addresses only ever showed made-up sample data. Old links now open the real page.
  async redirects() {
    const moved = {
      '/insights': '/dashboard',
      '/career-persona': '/dashboard',
      '/career-path': '/ai-planner',
      '/career-intelligence': '/job-trends',
      '/skill-gap': '/match-analysis',
      '/learning': '/ai-planner',
      '/resume': '/resume-builder',
      '/journey/career-path': '/ai-planner',
      '/journey/career-persona': '/dashboard',
      '/journey/interview-prep': '/interview',
      '/journey/job-trends': '/job-trends',
      '/journey/learning-guide': '/ai-planner',
      '/journey/peer-learning': '/peer-learning',
      '/journey/portfolio': '/portfolio-templates',
      '/journey/progress-dashboard': '/ai-planner',
      '/journey/resume-builder': '/resume-builder',
    }
    return Object.entries(moved).map(([source, destination]) => ({ source, destination, permanent: false }))
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5555'}/api/:path*`
      }
    ]
  },
  // Increase proxy timeout for long-running AI calls
  httpAgentOptions: {
    keepAlive: true,
  },
}

export default nextConfig
