import Image from 'next/image';
import Link from 'next/link';

const COLUMNS = [
  { title: 'Resume', links: [['Resume Builder', '/resume-builder'], ['Voice Resume', '/voice-resume'], ['Portfolio Studio', '/portfolio-templates'], ['JD Match', '/match-analysis']] },
  { title: 'Practice', links: [['Mock Interview', '/interview'], ['Coding Arena', '/coding-practice'], ['System Design', '/system-design'], ['Language Agent', '/lingua-coach']] },
  { title: 'Career', links: [['Jobs', '/linkedin-jobs'], ['Job Market', '/job-trends'], ['AI Planner', '/ai-planner'], ['Peer Learning', '/peer-learning']] },
];

export function Footer() {
  return (
    <footer className="relative z-10 w-full bg-background px-4 pb-8 pt-12 md:px-6 lg:px-8">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-4 lg:flex-row">
        <div className="flex w-full flex-col justify-between rounded-[2rem] bg-primary p-8 shadow-xl md:p-10 lg:w-1/3">
          <div className="flex items-center gap-2">
            <Image src="/nitiai.png" alt="" width={40} height={40} className="h-10 w-10 object-contain" />
            <span className="text-xl font-bold tracking-tight text-white">NitiAI</span>
          </div>
          <div className="pt-16">
            <h2 className="mb-6 text-2xl font-bold leading-tight tracking-tight text-white sm:text-3xl">Build your career journey</h2>
            <p className="text-xs text-white">© {new Date().getFullYear()} NitiAI, All rights reserved</p>
          </div>
        </div>

        <nav aria-label="Footer" className="grid w-full grid-cols-2 gap-x-6 gap-y-10 rounded-[2rem] border border-zinc-800/80 bg-[#0a0a0c] p-8 shadow-2xl md:grid-cols-3 md:p-12 lg:w-2/3 lg:p-16">
          {COLUMNS.map(({ title, links }) => (
            <div key={title} className="flex flex-col gap-4">
              <h3 className="mb-2 text-base font-semibold text-white">{title}</h3>
              {links.map(([name, href]) => <Link key={href} href={href} className="text-sm font-medium text-zinc-300 transition-colors hover:text-white">{name}</Link>)}
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
