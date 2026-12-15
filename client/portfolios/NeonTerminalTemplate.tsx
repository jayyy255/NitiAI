"use client"

import { useId } from "react"
import {
  Icon, Photo, TemplateProps, groupIcon, groupSkills, humanizeRole, initials, plural, round, safeUrl, seeded, yearsOfExperience,
} from "./shared"

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700;800&display=swap');
.nt.nt{--lime:#b4f01e;--bg:#060706;--panel:#0d0f0d;--line:#212420;--text:#f2f5ee;--dim:#9aa094;container-type:inline-size;background:var(--bg);color:var(--text);font-family:Inter,system-ui,sans-serif;font-size:15px;line-height:1.6;text-align:left}
.nt.nt *{box-sizing:border-box;margin:0;padding:0}
.nt.nt a{color:inherit;text-decoration:none}
.nt.nt ul,.nt.nt ol{list-style:none}
.nt.nt svg{display:block;flex:none}
.nt.nt :focus-visible{outline:2px solid var(--lime);outline-offset:3px}
.nt.nt .mono{font-family:'JetBrains Mono',ui-monospace,monospace}
.nt.nt .in{max-width:1180px;margin:0 auto;padding:0 20px}
.nt.nt .lime{color:var(--lime)}
.nt.nt .top{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:20px 0}
.nt.nt .logo{font-size:22px;font-weight:800;color:var(--lime)}
.nt.nt .links{display:none;gap:28px;font-size:12.500px}
.nt.nt .links a:hover{color:var(--lime)}
.nt.nt .btn{display:inline-flex;align-items:center;justify-content:center;gap:12px;min-height:44px;padding:0 20px;border:1px solid #454b40;border-radius:4px;font-size:12.500px;font-weight:500;white-space:nowrap;cursor:pointer;background:transparent;color:var(--text);transition:border-color .2s,background .2s}
.nt.nt .btn:hover{border-color:var(--lime)}
.nt.nt .btn.solid{background:var(--lime);border-color:var(--lime);color:#0a0c06;font-weight:700}
.nt.nt .btn.solid:hover{background:#c8ff3d}
.nt.nt .hero{position:relative;overflow:hidden;border-bottom:1px solid var(--line)}
.nt.nt .hero-g{display:grid;gap:40px;padding:36px 0 64px;align-items:center}
.nt.nt .hello{font-size:15px;color:var(--lime)}
.nt.nt h1{font-family:'JetBrains Mono',monospace;font-weight:800;font-size:clamp(34px,9.500cqw,64px);line-height:1.08;letter-spacing:-.02em;margin:12px 0 10px;overflow-wrap:anywhere}
.nt.nt .role{font-size:16px;letter-spacing:.02em}
.nt.nt .lead{color:var(--dim);max-width:46ch;margin:18px 0 26px}
.nt.nt .row{display:flex;flex-wrap:wrap;gap:12px}
.nt.nt .art{position:relative;min-width:0}
.nt.nt .globe{position:absolute;width:290px;right:-120px;top:50%;transform:translateY(-50%);color:var(--lime);opacity:.75}
.nt.nt .win{position:relative;border:1px solid #2a2e27;border-radius:8px;background:#0c0e0cf2;overflow:hidden}
.nt.nt .bar{display:flex;align-items:center;gap:7px;padding:12px 16px;border-bottom:1px solid var(--line);font-size:12px;color:var(--dim)}
.nt.nt .bar i{width:9px;height:9px;border-radius:50%;background:#4b5046}
.nt.nt .bar span{margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.nt.nt .bar b{width:7px;height:7px;border-radius:50%;background:var(--lime);margin-left:4px}
.nt.nt pre{font-family:'JetBrains Mono',monospace;font-size:12.500px;line-height:1.75;padding:16px;white-space:pre-wrap;overflow-wrap:anywhere}
.nt.nt pre .s{color:var(--lime)}
.nt.nt pre .c{color:#7d8f4c}
.nt.nt section.sec{padding:56px 0;border-bottom:1px solid var(--line)}
.nt.nt h2{font-family:'JetBrains Mono',monospace;font-size:14px;font-weight:500;color:var(--lime);margin-bottom:24px}
.nt.nt .about{display:grid;gap:32px}
.nt.nt .ph{position:relative;padding:8px;max-width:320px}
.nt.nt .ph:before,.nt.nt .ph:after{content:"";position:absolute;width:26px;height:26px;border:solid var(--lime);border-width:1px 1px 0 0;right:0;top:0}
.nt.nt .ph:after{border-width:0 0 1px 1px;right:auto;top:auto;left:0;bottom:0}
.nt.nt .pic{width:100%;aspect-ratio:4/3.600;filter:grayscale(1) contrast(1.080);background:#1a1d18}
.nt.nt .big{font-size:clamp(21px,3.200cqw,30px);line-height:1.35;font-weight:500;max-width:32ch}
.nt.nt .stats{display:flex;flex-wrap:wrap;gap:20px 44px;margin-top:28px;padding-top:24px;border-top:1px solid var(--line)}
.nt.nt .stat{display:flex;align-items:center;gap:14px}
.nt.nt .ic{display:grid;place-items:center;width:42px;height:42px;border:1px solid #30352b;border-radius:5px;color:var(--lime)}
.nt.nt .num{font-family:'JetBrains Mono',monospace;font-size:24px;line-height:1.1;color:var(--lime)}
.nt.nt .lab{font-size:12.500px;color:var(--dim)}
.nt.nt .cards{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}
.nt.nt .card{border:1px solid var(--line);border-radius:6px;background:var(--panel);padding:20px;transition:border-color .2s}
.nt.nt .card:hover{border-color:#5d7a1a}
.nt.nt .card>svg{color:var(--lime);margin-bottom:16px}
.nt.nt h3{font-size:16px;font-weight:600;line-height:1.35}
.nt.nt .card p,.nt.nt .pb p,.nt.nt .job p{color:var(--dim);font-size:14px;margin-top:6px}
.nt.nt .projs{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))}
.nt.nt .proj{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:6px;background:var(--panel);overflow:hidden;transition:border-color .2s,transform .2s}
.nt.nt .proj:hover{border-color:var(--lime);transform:translateY(-3px)}
.nt.nt .proj .shot{width:100%;height:auto;border-bottom:1px solid var(--line);color:var(--lime)}
.nt.nt .pb{flex:1;display:flex;flex-direction:column;padding:18px}
.nt.nt .pf{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:auto;padding-top:16px}
.nt.nt .tags{display:flex;flex-wrap:wrap;gap:6px}
.nt.nt .tags li{font-family:'JetBrains Mono',monospace;font-size:11.500px;padding:3px 8px;border-radius:3px;background:#1a1d18;color:#ccd2c4}
.nt.nt .go{display:grid;place-items:center;width:40px;height:40px;flex:none;border:1px solid #30352b;border-radius:4px;color:var(--lime)}
.nt.nt .go:hover{background:var(--lime);color:#0a0c06}
.nt.nt .jobs{position:relative}
.nt.nt .job{position:relative;display:grid;gap:4px;padding:0 0 32px 30px}
.nt.nt .job:last-child{padding-bottom:0}
.nt.nt .job:before{content:"";position:absolute;left:3px;top:8px;width:9px;height:9px;border-radius:50%;background:var(--lime);box-shadow:0 0 0 4px #b4f01e33}
.nt.nt .job:after{content:"";position:absolute;left:7px;top:22px;bottom:-4px;width:1px;background:#4d6417}
.nt.nt .job:last-child:after{display:none}
.nt.nt .when{font-family:'JetBrains Mono',monospace;font-size:12.500px;color:var(--lime)}
.nt.nt .co{color:var(--dim);font-size:14px}
.nt.nt .contact{display:grid;gap:32px}
.nt.nt .contact li{display:flex;align-items:center;gap:14px;margin-top:14px;overflow-wrap:anywhere}
.nt.nt form{display:grid;gap:12px;border:1px solid #30352b;border-radius:6px;background:var(--panel);padding:20px}
.nt.nt label{font-size:13px;color:var(--dim)}
.nt.nt form input,.nt.nt form textarea{display:block;width:100%;margin-top:6px;padding:11px 12px;border:1px solid #30352b!important;border-radius:4px!important;background:#080a08!important;color:var(--text)!important;font:inherit;font-size:15px;resize:vertical}
.nt.nt form input:focus,.nt.nt form textarea:focus{border-color:var(--lime)!important;outline:none}
.nt.nt .foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding:26px 0;font-size:13px;color:var(--dim)}
.nt.nt .foot .row a{display:grid;place-items:center;width:44px;height:44px}
.nt.nt .foot .row a:hover{color:var(--lime)}
@container (min-width:760px){
.nt.nt .in{padding:0 40px}
.nt.nt .links{display:flex}
.nt.nt .about{grid-template-columns:300px 1fr;align-items:center}
.nt.nt .job{grid-template-columns:1fr 1.300fr;column-gap:32px}
.nt.nt .job p{grid-column:2;grid-row:1/4;margin:0}
.nt.nt .contact{grid-template-columns:1fr 1fr;align-items:start}
}
@container (min-width:960px){
.nt.nt .hero-g{grid-template-columns:1fr 1.050fr;padding:56px 0 84px;gap:48px}
.nt.nt .globe{width:340px;right:-190px}
.nt.nt h1{font-size:clamp(40px,5.200cqw,64px)}
}
@media (prefers-reduced-motion:reduce){.nt.nt *{transition:none!important}}
`

/** Wireframe sphere: meridians and parallels as ellipses, plus a few lit nodes. */
function Globe() {
  const lines = [1, 2, 3, 4, 5, 6].map((i) => round(96 * Math.cos((i * Math.PI) / 14)))
  const rand = seeded("globe")
  const nodes = Array.from({ length: 46 }, () => {
    const a = rand() * Math.PI * 2
    const r = 94 * Math.sqrt(rand())
    return [round(100 + r * Math.cos(a)), round(100 + r * Math.sin(a)), round(0.5 + rand())]
  })
  return (
    <svg className="globe" viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth=".45" aria-hidden="true">
      <circle cx="100" cy="100" r="96" strokeWidth="1.300" />
      <g transform="rotate(-18 100 100)" opacity=".65">
        {lines.map((rx) => <ellipse key={`m${rx}`} cx="100" cy="100" rx={round(96 * Math.sqrt(1 - (rx / 96) ** 2))} ry="96" />)}
        {[-72, -48, -24, 0, 24, 48, 72].map((y) => <ellipse key={y} cx="100" cy={100 + y} rx={round(Math.sqrt(96 ** 2 - y ** 2))} ry={round(Math.sqrt(96 ** 2 - y ** 2) * 0.22)} />)}
      </g>
      <g fill="currentColor" stroke="none">{nodes.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>
    </svg>
  )
}

/** Generated cover for a project: one of three interface sketches, chosen by its name. */
function Shot({ seed, index }: { seed: string; index: number }) {
  const rand = seeded(seed)
  const kind = index % 3 // neighbours always differ
  const pts = Array.from({ length: 9 }, (_, i) => [76 + i * 27, round(112 - rand() * 62)])
  return (
    <svg className="shot" viewBox="0 0 320 160" aria-hidden="true">
      <rect width="320" height="160" fill="#090b09" />
      <rect width="56" height="160" fill="#10130f" />
      {[22, 42, 62, 82, 102].map((y, i) => <rect key={y} x="14" y={y} width={i === 1 ? 30 : 22} height="4" rx="2" fill={i === 1 ? "currentColor" : "#333a2d"} />)}
      <rect x="76" y="20" width={round(60 + rand() * 60)} height="7" rx="2" fill="#dfe5d6" />
      {kind === 0 && (
        <g>
          <path d={`M76 136 L${pts.map((p) => p.join(" ")).join(" L")} L292 136Z`} fill="currentColor" opacity=".2" />
          <path d={`M${pts.map((p) => p.join(" ")).join(" L")}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
        </g>
      )}
      {kind === 1 && [0, 1, 2].map((c) => (
        <g key={c}>
          <rect x={76 + c * 76} y="42" width="30" height="4" rx="2" fill="#59604f" />
          {Array.from({ length: 2 + Math.floor(rand() * 2) }, (_, r) => (
            <g key={r}>
              <rect x={76 + c * 76} y={54 + r * 30} width="66" height="24" rx="3" fill="#171b15" stroke="#2c3227" />
              <rect x={83 + c * 76} y={63 + r * 30} width={round(20 + rand() * 30)} height="4" rx="2" fill={r === 0 ? "currentColor" : "#59604f"} />
            </g>
          ))}
        </g>
      ))}
      {kind === 2 && Array.from({ length: 14 }, (_, i) => {
        const h = round(14 + rand() * 72)
        return <rect key={i} x={76 + i * 15.6} y={round(136 - h)} width="9" height={h} rx="1.500" fill="currentColor" opacity={h > 60 ? 1 : 0.35} />
      })}
    </svg>
  )
}

export default function NeonTerminalTemplate({ data }: TemplateProps) {
  const id = useId()
  const role = humanizeRole(data.targetRole)
  const name = data.name || "Your Name"
  const [first, ...rest] = name.split(/\s+/)
  const groups = groupSkills(data.skills || [])
  const repos = data.repos || []
  const jobs = data.experiences || []
  const years = yearsOfExperience(jobs)
  const github = data.username ? `https://github.com/${encodeURIComponent(data.username)}` : undefined
  const linkedin = safeUrl(data.linkedinUrl)
  const handle = name.replace(/[^a-zA-Z0-9]/g, "") || "developer"

  const nav = [
    ["about", "ABOUT", true],
    ["skills", "SKILLS", groups.length > 0],
    ["projects", "PROJECTS", repos.length > 0],
    ["experience", "EXPERIENCE", jobs.length > 0],
    ["contact", "CONTACT", true],
  ].filter((n) => n[2]) as Array<[string, string, boolean]>

  const stats = [
    years && { icon: "terminal" as const, n: `${years}+`, l: plural(years, "year") + " of experience" },
    repos.length > 0 && { icon: "code" as const, n: repos.length, l: plural(repos.length, "project") + " shown here" },
    data.skills?.length > 0 && { icon: "layers" as const, n: data.skills.length, l: "tools and languages" },
  ].filter(Boolean) as Array<{ icon: "terminal" | "code" | "layers"; n: string | number; l: string }>

  return (
    <div className="nt">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <header className="hero" id={`${id}top`}>
        <div className="in">
          <div className="top mono">
            <a className="logo" href={`#${id}top`}>{initials(name)}_</a>
            <nav className="links" aria-label="Sections">{nav.map(([k, l]) => <a key={k} href={`#${id}${k}`}>{l}</a>)}</nav>
            <a className="btn" href={`mailto:${data.email}`}>LET&apos;S TALK <Icon name="arrowUpRight" size={15} /></a>
          </div>
          <div className="hero-g">
            <div>
              <p className="hello mono">&lt; Hello, I&apos;m /&gt;</p>
              <h1>{first} {rest.length > 0 && <span className="lime">{rest.join(" ")}</span>}</h1>
              <p className="role mono">{role}</p>
              {data.bio && <p className="lead">{data.bio}</p>}
              <div className="row mono" style={data.bio ? undefined : { marginTop: 26 }}>
                <a className="btn solid" href={`#${id}${repos.length ? "projects" : "contact"}`}>{repos.length ? "VIEW MY WORK" : "GET IN TOUCH"} <Icon name="arrow" size={16} /></a>
                {github && <a className="btn" href={github} target="_blank" rel="noreferrer">GITHUB <Icon name="github" size={16} /></a>}
              </div>
            </div>
            <div className="art">
              <Globe />
              <div className="win">
                <div className="bar mono"><i /><i /><i /><span>{data.username || "dev"}@portfolio</span><b /></div>
                <pre>
                  const {handle} = {"{\n"}
                  {"  role: "}<span className="s">&apos;{role}&apos;</span>{",\n"}
                  {data.location && <>{"  based: "}<span className="s">&apos;{data.location}&apos;</span>{",\n"}</>}
                  {groups.length > 0 && <>{"  focus: ["}<span className="s">{groups.slice(0, 3).map((g) => `'${g.title}'`).join(", ")}</span>{"],\n"}</>}
                  {data.skills?.length > 0 && <>{"  tech: [\n    "}<span className="s">{data.skills.slice(0, 8).map((s) => `'${s}'`).join(", ")}</span>{"\n  ],\n"}</>}
                  {"};\n\n"}
                  <span className="c">{`// contact: ${data.email || "see below"}`}</span>
                </pre>
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="sec" id={`${id}about`}>
        <div className="in">
          <h2>ABOUT ME</h2>
          <div className="about">
            <div className="ph"><Photo data={data} className="pic" /></div>
            <div>
              <p className="big">I&apos;m {name}, a <span className="lime">{role.toLowerCase()}</span>{data.location && <> based in <span className="lime">{data.location}</span></>}.</p>
              {stats.length > 0 && (
                <div className="stats">
                  {stats.map((s) => (
                    <div className="stat" key={s.l}><span className="ic"><Icon name={s.icon} size={20} /></span><div><div className="num">{s.n}</div><div className="lab">{s.l}</div></div></div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {groups.length > 0 && (
        <section className="sec" id={`${id}skills`}>
          <div className="in">
            <h2>SKILLS</h2>
            <div className="cards">
              {groups.map((g) => <div className="card" key={g.title}><Icon name={groupIcon(g.title)} size={28} /><h3>{g.title}</h3><p>{g.skills.join(", ")}</p></div>)}
            </div>
          </div>
        </section>
      )}

      {repos.length > 0 && (
        <section className="sec" id={`${id}projects`}>
          <div className="in">
            <h2>PROJECTS</h2>
            <div className="projs">
              {repos.map((r, i) => {
                const url = safeUrl(r.url)
                return (
                  <article className="proj" key={`${r.name}${i}`}>
                    <Shot seed={r.name} index={i} />
                    <div className="pb">
                      <h3>{r.name}</h3>
                      <p>{r.description}</p>
                      <div className="pf">
                        <ul className="tags">{(r.detectedTools || []).slice(0, 5).map((t) => <li key={t}>{t}</li>)}</ul>
                        {url && <a className="go" href={url} target="_blank" rel="noreferrer" aria-label={`Open ${r.name}`}><Icon name="arrowUpRight" /></a>}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {jobs.length > 0 && (
        <section className="sec" id={`${id}experience`}>
          <div className="in">
            <h2>EXPERIENCE</h2>
            <ol className="jobs">
              {jobs.map((e, i) => (
                <li className="job" key={`${e.company}${i}`}>
                  {e.period && <span className="when">{e.period}</span>}
                  <h3>{e.role}</h3>
                  <span className="co">{e.company}</span>
                  <p>{e.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      <section className="sec" id={`${id}contact`}>
        <div className="in">
          <h2>CONTACT</h2>
          <div className="contact">
            <div>
              <p className="big">Have a project or a role in mind? Write to me.</p>
              <ul>
                {data.email && <li><span className="ic"><Icon name="mail" /></span><a href={`mailto:${data.email}`}>{data.email}</a></li>}
                {data.location && <li><span className="ic"><Icon name="pin" /></span>{data.location}</li>}
              </ul>
            </div>
            {/* A static page has no server: this opens the visitor's mail app with the message filled in. */}
            <form action={`mailto:${data.email}`} method="post" encType="text/plain">
              <label>Your name<input name="Name" autoComplete="name" required /></label>
              <label>Message<textarea name="Message" rows={4} required /></label>
              <button className="btn solid mono" type="submit">WRITE EMAIL <Icon name="arrow" size={16} /></button>
            </form>
          </div>
        </div>
      </section>

      <footer className="in">
        <div className="foot">
          <span>© {new Date().getFullYear()} {name}</span>
          <div className="row">
            {github && <a href={github} target="_blank" rel="noreferrer" aria-label="GitHub"><Icon name="github" /></a>}
            {linkedin && <a href={linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn"><Icon name="linkedin" /></a>}
            <a href={`#${id}top`} aria-label="Back to top"><Icon name="arrowUp" /></a>
          </div>
        </div>
      </footer>
    </div>
  )
}
