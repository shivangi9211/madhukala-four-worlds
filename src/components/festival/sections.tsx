import { useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Copy, Download, Instagram, Menu, Play, X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button } from '@/components/ui/button';
import { images, memories, worlds, type World } from './data';

type OpenDetail = (detail: World | 'join' | 'social' | 'archive') => void;

export function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: .7 }}>{children}</motion.div>;
}

export function Hero({ open }: { open: OpenDetail }) {
  const [menu, setMenu] = useState(false);
  const reduced = useReducedMotion();
  return <>
    <header className="site-nav">
      <a className="wordmark" href="#home" aria-label="MADHUKALA home"><span className="brand-star">✳</span>MADHUKALA</a>
      <nav className="nav-links" aria-label="Main navigation"><a href="#worlds">THE EXPERIENCE</a><a href="#archive">THE ARCHIVE</a><a href="#mumbai">OUR CITY</a></nav>
      <Button variant="cult" className="nav-join" onClick={() => open('join')}>JOIN THE CULT <ArrowUpRight /></Button>
      <Button variant="editorial" size="icon" className="mobile-menu-button" aria-label={menu ? 'Close menu' : 'Open menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</Button>
      {menu && <nav className="mobile-nav" aria-label="Mobile navigation">{[['THE EXPERIENCE', 'worlds'], ['THE ARCHIVE', 'archive'], ['OUR CITY', 'mumbai'], ['MAKE YOUR STORY', 'story']].map(([label, id]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>{label} <ArrowUpRight className="inline size-5" /></a>)}</nav>}
    </header>
    <section className="hero" id="home">
      <img src={images.concert} width={1920} height={1024} alt="Crimson concert lights cutting across an electric crowd" className="hero-image" fetchPriority="high" />
      <div className="hero-shade" />
      <div className="hero-content">
        <div className="hero-topline"><span className="eyebrow">MUMBAI — CITY OF DREAMS</span><span className="eyebrow"><i className="live-dot" />A CULTURAL UPRISING</span></div>
        <h1 className="display hero-title" aria-label="MADHUKALA">{['MADHU', 'KALA'].map((word, i) => <span key={word} className={`overflow-hidden ${i ? 'red' : ''}`}><motion.span initial={reduced ? false : { y: '110%' }} animate={{ y: 0 }} transition={{ duration: .85, delay: .25 + i * .15, ease: [.22, 1, .36, 1] }}>{word}</motion.span></span>)}</h1>
        <div className="hero-bottom"><p className="hero-tagline">Mumbai dreams.<br /><em>Madhukala screams.</em></p><div className="hero-actions"><Button variant="cult" asChild><a href="#worlds">ENTER THE CULT <ArrowUpRight /></a></Button><Button variant="editorial" asChild><a href="#archive"><Play className="size-3" /> RELIVE THE MADNESS</a></Button></div></div>
      </div>
      <div className="eyebrow hero-side">CULTURE IS NOT FOR THE QUIET.</div>
      <div className="cult-stamp" aria-hidden="true">NOT A FEST.<span>A CULT.</span>EST. IN MUMBAI</div>
      <div className="hero-foot"><a href="#intro" className="eyebrow"><ArrowDown className="size-3" /> SCROLL INTO THE MADNESS</a><span className="eyebrow">MUSIC · DANCE · FASHION · DRAMA</span><span className="eyebrow">19.0760° N / 72.8777° E</span></div>
    </section>
    <div className="ticker" aria-hidden="true"><div className="ticker-track">{Array.from({ length: 4 }, (_, i) => <span className="flex items-center gap-8" key={i}>FOUR ART FORMS <span className="ticker-star">✳</span> ONE FEVER DREAM <span className="ticker-star">✳</span> MUMBAI DREAMS. MADHUKALA SCREAMS. <span className="ticker-star">✳</span></span>)}</div></div>
  </>;
}

export function Introduction() {
  return <Reveal className="intro section-pad"><div className="intro-note"><span className="eyebrow text-muted-foreground">01 / THE MANIFESTO</span><span className="eyebrow">NOT FOR EVERYONE.<br />AND THAT’S THE POINT.</span></div><div><h2 className="display">THIS ISN’T ANOTHER FEST.<br />IT’S A <span>CULT OF CREATIVITY.</span></h2><p className="mt-5 max-w-lg text-sm leading-7 text-muted-foreground">For the ones who feel too much. Create too loud. Dream too big.<br />Four art forms. One city. A beautiful kind of chaos.</p></div></Reveal>;
}

export function Archive({ open, index, setIndex }: { open: OpenDetail; index: number; setIndex: (index: number) => void }) {
  const memory = memories[index] ?? memories[0];
  if (!memory) return null;
  return <section className="section-pad" id="archive"><Reveal><div className="section-header"><div><div className="eyebrow text-primary mb-4">02 / EVIDENCE OF THE MADNESS</div><h2 className="display section-heading">THE CULT ARCHIVE<span className="text-primary">.</span></h2></div><p>Last year wasn’t an event.<br /><span className="text-foreground">It was a fever dream.</span></p></div>
    <div className="archive-grid"><div><div className="archive-image"><Button variant="editorial" className="archive-photo-link" onClick={() => open('archive')} aria-label="Open archive photograph"><motion.img key={memory.image} initial={{ opacity: .3 }} animate={{ opacity: 1 }} src={memory.image} alt={memory.caption} width={1920} height={1024} loading="lazy" /><span className="eyebrow archive-image-tag">{memory.label} <ArrowUpRight className="inline size-4 ml-4" /></span></Button></div><div className="archive-miniatures">{memories.map((m, i) => <Button key={m.label} variant="editorial" className={`archive-thumbnail ${index === i ? 'active' : ''}`} onClick={() => setIndex(i)} aria-label={`View archive moment ${i + 1}`} aria-pressed={index === i}><img src={m.image} width={90} height={72} loading="lazy" alt={m.label} /></Button>)}</div></div><div className="archive-copy"><div className="eyebrow text-primary">MEMORY / 0{index + 1}</div><h3>{memory.caption}</h3><p className="text-sm leading-7 text-muted-foreground">The lights. The noise. The feeling.<br />A little of the madness, frozen in time.</p><div className="archive-controls"><Button variant="editorial" className="icon-control" aria-label="Previous archive moment" onClick={() => setIndex((index + memories.length - 1) % memories.length)}><ArrowLeft /></Button><span className="eyebrow">0{index + 1} <span className="text-muted-foreground">/ 04</span></span><Button variant="editorial" className="icon-control" aria-label="Next archive moment" onClick={() => setIndex((index + 1) % memories.length)}><ArrowRight /></Button></div><p className="eyebrow text-muted-foreground mt-8">CONCEPT ARCHIVE · EVENT PHOTOGRAPHY TO FOLLOW</p></div></div>
  </Reveal></section>;
}

export function Worlds({ open }: { open: OpenDetail }) {
  return <section className="section-pad worlds-section" id="worlds"><Reveal><div className="section-header"><div><div className="eyebrow text-primary mb-4">03 / FIND YOUR FREQUENCY</div><h2 className="display section-heading">FOUR WORLDS.<br />NO BOUNDARIES.</h2></div><p>Pick your obsession.<br />Or lose yourself in all four.</p></div><div className="worlds-grid">{worlds.map(w => <article className={`world world-${w.id}`} key={w.id}><img src={w.image} width={832} height={1216} loading="lazy" alt={`${w.name.toLowerCase()} concept photography`} /><div className="world-overlay" /><span className="eyebrow world-number">/{w.number}</span><div className="world-content"><span className="eyebrow text-primary">{w.title}</span><h3 className="display">{w.name}</h3><p>{w.copy}</p><Button variant="editorial" onClick={() => open(w)}>{w.cta} <ArrowUpRight /></Button></div></article>)}</div></Reveal></section>;
}

export function Mumbai() {
  return <section className="mumbai-section" id="mumbai"><img src={images.mumbai} width={1536} height={1024} loading="lazy" alt="Mumbai’s Marine Drive and the city skyline at night" /><div className="mumbai-shade" /><Reveal className="mumbai-content"><span className="eyebrow">04 / BORN IN BOMBAY. MADE IN MUMBAI.</span><h2 className="display">MADE OF DREAMS.<br />BUILT ON <span>MADNESS.</span></h2><p>In a city where everyone is chasing a dream,<br />we built a place where dreams collide.</p><div className="city-route"><span className="eyebrow">THE LOCAL</span><span className="eyebrow">MARINE DRIVE</span><span className="eyebrow text-primary">MADHUKALA</span></div><p className="eyebrow mt-5">MUMBAI — SAPNO KA SEHER</p></Reveal></section>;
}

export function Experience() {
  const gallery = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const items = [{ image: images.concert, title: 'LIVE. LOUD. LIMITLESS.', label: 'LIVE MUSIC' }, { image: images.dance, title: 'LET THE BODY TALK.', label: 'DANCE BATTLES' }, { image: images.fashion, title: 'BREAK THE DRESS CODE.', label: 'FASHION SHOWCASES' }, { image: images.drama, title: 'ALL THE WORLD’S A STAGE.', label: 'THEATRE & DRAMA' }, { image: images.concert, title: 'EXPECT THE UNEXPECTED.', label: 'PERFORMANCES & CROWD ENERGY' }];
  return <section className="section-pad experience-section" id="experience"><Reveal><div className="section-header"><div><div className="eyebrow text-primary mb-4">05 / NO ORDINARY MOMENTS</div><h2 className="display section-heading">WHAT YOU’RE<br />WALKING INTO.</h2></div><div><p className="mb-5">One city. Four stages of madness.<br />Zero ordinary moments.</p><div className="flex gap-3"><Button variant="editorial" className="icon-control" aria-label="Previous experiences" onClick={() => gallery.current?.scrollBy({ left: -360, behavior: reduced ? 'instant' : 'smooth' })}><ArrowLeft /></Button><Button variant="editorial" className="icon-control" aria-label="Next experiences" onClick={() => gallery.current?.scrollBy({ left: 360, behavior: reduced ? 'instant' : 'smooth' })}><ArrowRight /></Button></div></div></div><div className="experience-gallery" ref={gallery}>{items.map((item, i) => <article className="experience-item" key={item.title}><img src={item.image} width={832} height={1216} loading="lazy" alt={item.label} /><div className="eyebrow text-primary mt-5">0{i + 1} / {item.label}</div><h3 className="display">{item.title}</h3></article>)}</div></Reveal></section>;
}

export function StoryPoster() {
  return <div className="story-poster"><img src={images.concert} alt="Concert crowd in a crimson story poster" width={1920} height={1024} loading="lazy" /><div className="story-poster-content"><div className="eyebrow">MUMBAI — CITY OF DREAMS<br />CULTURE IS NOT FOR THE QUIET.</div><h3 className="display">I DON’T<br />FOLLOW<br />THE CROWD.<br /><span>I FOLLOW<br />THE CULT.</span></h3><div><div className="display story-poster-bottom">MADHUKALA ✳</div><div className="eyebrow mt-3">MUMBAI DREAMS. MADHUKALA SCREAMS.</div></div></div></div>;
}

export function ShareSection({ open }: { open: () => void }) {
  return <section className="section-pad share-section" id="story"><Reveal className="share-copy"><span className="eyebrow text-primary">06 / TAKE A LITTLE MADNESS WITH YOU</span><h2 className="display">YOU HAD TO<br />BE THERE.<br /><span className="text-primary">OR DID YOU?</span></h2><p>Some things are too good to keep to yourself.<br />Make a little noise. Leave a little evidence.</p><Button variant="cult" onClick={open}>MAKE YOUR STORY <ArrowUpRight /></Button></Reveal><Reveal><StoryPoster /></Reveal></section>;
}

export function Footer({ open }: { open: OpenDetail }) {
  return <><section className="section-pad final-section" id="join"><Reveal><div className="eyebrow text-primary mb-7">THIS CITY DOESN’T DO ORDINARY. NEITHER DO WE.</div><h2 className="display">THE CITY IS<br />DREAMING.<br /><span>ARE YOU?</span></h2><p>MADHUKALA. Mumbai’s cult of culture.</p><div className="final-actions"><Button variant="cult" onClick={() => open('join')}>JOIN THE CULT <ArrowUpRight /></Button><Button variant="editorial" onClick={() => open('social')}>FOLLOW THE MADNESS <Instagram /></Button></div></Reveal></section><footer className="footer"><div className="footer-top"><div><a href="#home" className="wordmark"><span className="brand-star">✳</span>MADHUKALA</a><p className="eyebrow text-muted-foreground mt-3">MUMBAI — SAPNO KA SEHER</p></div><div className="footer-links"><a href="#archive">THE ARCHIVE</a><a href="#worlds">THE EXPERIENCE</a><Button variant="editorial" className="h-auto p-0" onClick={() => open('social')} aria-label="Festival Instagram"><Instagram /></Button></div></div><div className="footer-bottom"><span>© MADHUKALA · A CULT OF CREATIVITY</span><span>EVENT DATE / TO BE ANNOUNCED</span><span>CONTACT / COMING SOON</span><span>CONCEPT FESTIVAL · ALL IMAGERY IS ILLUSTRATIVE</span></div></footer></>;
}

export function FestivalDialog({ detail, onClose, archiveIndex }: { detail: World | 'join' | 'social' | 'archive' | null; onClose: () => void; archiveIndex: number }) {
  const world = detail && typeof detail === 'object' ? detail : null;
  const memory = memories[archiveIndex];
  const title = world ? world.title : detail === 'archive' ? 'THE CULT ARCHIVE.' : detail === 'social' ? 'THE WORD IS COMING.' : 'YOU’RE OUR KIND OF CHAOS.';
  const description = world ? world.copy : detail === 'archive' ? memory?.caption : detail === 'social' ? 'The official social channels are still under wraps. Until then, make your story and spread the madness.' : 'Four art forms. One fever dream. The next chapter of MADHUKALA is taking shape.';
  return <Dialog.Root open={detail !== null} onOpenChange={value => { if (!value) onClose(); }}><Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-content"><Dialog.Close asChild><Button variant="editorial" size="icon" className="dialog-close" aria-label="Close dialog"><X /></Button></Dialog.Close><div className="eyebrow text-primary">MADHUKALA / {world?.name ?? (detail === 'archive' ? 'CONCEPT MEMORIES' : 'THE NEXT CHAPTER')}</div><Dialog.Title className="display dialog-title">{title}</Dialog.Title><Dialog.Description className="dialog-description">{description}</Dialog.Description>{(world || detail === 'archive') && <img className="dialog-image" src={world?.image ?? memory?.image} alt={world?.name ?? 'Archive concept moment'} width={832} height={1216} />}{world && <p className="dialog-description">{world.detail}</p>}<div className="dialog-note"><p className="eyebrow text-muted-foreground">{detail === 'archive' ? 'ILLUSTRATIVE CONCEPT PHOTOGRAPHY · REAL MEMORIES TO FOLLOW' : 'EVENT DATE, VENUE & REGISTRATION / TO BE ANNOUNCED'}</p></div>{detail === 'social' && <Button variant="cult" className="mt-6" asChild><a href="#story" onClick={onClose}>MAKE YOUR STORY <ArrowUpRight /></a></Button>}</Dialog.Content></Dialog.Portal></Dialog.Root>;
}

export function ShareDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText('Mumbai dreams. Madhukala screams. #MADHUKALA'); setStatus('Tagline copied. Let the city hear it.'); }
    catch { setStatus('Mumbai dreams. Madhukala screams. #MADHUKALA'); }
  }
  async function downloadStory() {
    setBusy(true);
    try {
      await document.fonts.ready;
      const canvas = document.createElement('canvas'); canvas.width = 1080; canvas.height = 1920;
      const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Canvas unavailable');
      const photo = new Image(); photo.src = images.concert; await photo.decode();
      const css = getComputedStyle(document.documentElement);
      ctx.fillStyle = css.getPropertyValue('--primary').trim(); ctx.fillRect(0, 0, 1080, 1920);
      ctx.globalAlpha = .5; ctx.globalCompositeOperation = 'multiply';
      const ratio = Math.max(1080 / photo.width, 1920 / photo.height); const width = photo.width * ratio; const height = photo.height * ratio;
      ctx.drawImage(photo, (1080 - width) / 2, (1920 - height) / 2, width, height);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = css.getPropertyValue('--foreground').trim(); ctx.font = '30px "IBM Plex Mono"';
      ctx.fillText('MUMBAI — CITY OF DREAMS', 90, 130); ctx.fillText('CULTURE IS NOT FOR THE QUIET.', 90, 180);
      ctx.font = '160px Anton'; ['I DON’T', 'FOLLOW', 'THE CROWD.'].forEach((line, i) => ctx.fillText(line, 90, 630 + i * 177));
      ctx.fillStyle = css.getPropertyValue('--background').trim(); ['I FOLLOW', 'THE CULT.'].forEach((line, i) => ctx.fillText(line, 90, 1165 + i * 177));
      ctx.fillStyle = css.getPropertyValue('--foreground').trim(); ctx.font = '106px Anton'; ctx.fillText('MADHUKALA', 90, 1720); ctx.font = '28px "IBM Plex Mono"'; ctx.fillText('MUMBAI DREAMS. MADHUKALA SCREAMS.', 90, 1800);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')); if (!blob) throw new Error('Image unavailable');
      const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'madhukala-my-story.png'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setStatus('Your story is downloaded. Make some noise.');
    } catch { setStatus('Couldn’t create your story. Please try again.'); }
    finally { setBusy(false); }
  }
  return <Dialog.Root open={isOpen} onOpenChange={value => { if (!value) onClose(); }}><Dialog.Portal><Dialog.Overlay className="dialog-overlay" /><Dialog.Content className="dialog-content"><Dialog.Close asChild><Button variant="editorial" size="icon" className="dialog-close" aria-label="Close story"><X /></Button></Dialog.Close><div className="eyebrow text-primary">YOUR STORY / YOUR CULT</div><Dialog.Title className="display dialog-title">SPREAD THE MADNESS.</Dialog.Title><Dialog.Description className="dialog-description">I don’t follow the crowd. I follow the cult.</Dialog.Description><div className="my-8"><StoryPoster /></div><div className="flex flex-wrap gap-5 justify-center"><Button variant="cult" onClick={downloadStory} disabled={busy}><Download />{busy ? 'CREATING…' : 'DOWNLOAD STORY'}</Button><Button variant="editorial" onClick={copy}><Copy /> COPY TAGLINE</Button></div><p className="share-status text-center" role="status">{status}</p></Dialog.Content></Dialog.Portal></Dialog.Root>;
}