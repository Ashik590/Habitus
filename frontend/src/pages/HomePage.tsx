import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import readIllustration from '../assets/practice-step-read.webp'
import recordIllustration from '../assets/practice-step-record.webp'
import reviewIllustration from '../assets/practice-step-review.webp'
import { useAuth } from '../auth/useAuth'
import {
  BotanicalPetalIcon,
  CompassTargetIcon,
  MicIcon,
  PaperPlaneIcon,
  SparkleBadgeIcon,
  TimerPulseIcon,
  TrendUpIcon,
} from '../components/EditorialIcons'
import { ExerciseLockIcon } from '../components/ExerciseAccessNotice'
import { HomeSkyAnimations } from '../components/HomeSkyAnimations'
import { TopicIllustration } from '../components/TopicIllustration'
import { hasBengaliPractice, practiceEntryPath, practiceExercisesPath } from '../lib/practice'
import { topics } from '../lib/topics'
import type { CefrLevel } from '../types/api'

interface HeroDemoItem {
  code: string
  languageLabel: string
  levelBadge: string
  flag: string
  bengaliPrompt: string
  spokenAnswer: string
  overall: number
  metrics: ReadonlyArray<{ label: string; score: number; tone: 'rose' | 'gold' | 'purple' }>
  milestoneBadge: string
}

const heroDemos: readonly HeroDemoItem[] = [
  {
    code: 'en',
    languageLabel: 'English',
    levelBadge: 'Speaking A2',
    flag: '🇬🇧',
    bengaliPrompt: 'আমি প্রতিদিন সকালে নতুন শব্দ শিখি এবং কথা বলার অভ্যাস করি।',
    spokenAnswer: 'I learn new words every morning and practice speaking.',
    overall: 96,
    metrics: [
      { label: 'Accuracy', score: 98, tone: 'rose' },
      { label: 'Grammar', score: 97, tone: 'gold' },
      { label: 'Naturalness', score: 95, tone: 'gold' },
      { label: 'Fluency', score: 94, tone: 'purple' },
    ],
    milestoneBadge: 'CEFR A2 Cleared · Spoken Fluency',
  },
  {
    code: 'de',
    languageLabel: 'German',
    levelBadge: 'Speaking B1',
    flag: '🇩🇪',
    bengaliPrompt: 'অফিসের কাজ শেষ করে আজ সন্ধ্যায় বন্ধুদের সাথে দেখা করব।',
    spokenAnswer: 'Nach der Arbeit treffe ich mich heute Abend mit meinen Freunden.',
    overall: 92,
    metrics: [
      { label: 'Accuracy', score: 95, tone: 'rose' },
      { label: 'Grammar', score: 90, tone: 'gold' },
      { label: 'Naturalness', score: 91, tone: 'gold' },
      { label: 'Fluency', score: 92, tone: 'purple' },
    ],
    milestoneBadge: 'CEFR B1 On Track · Verb-Second Flow',
  },
  {
    code: 'es',
    languageLabel: 'Spanish',
    levelBadge: 'Speaking A2',
    flag: '🇪🇸',
    bengaliPrompt: 'রাতের খাবারের জন্য আমরা জানালার পাশের একটি টেবিল চাই।',
    spokenAnswer: 'Para la cena queremos una mesa junto a la ventana.',
    overall: 94,
    metrics: [
      { label: 'Accuracy', score: 96, tone: 'rose' },
      { label: 'Grammar', score: 93, tone: 'gold' },
      { label: 'Naturalness', score: 95, tone: 'gold' },
      { label: 'Fluency', score: 92, tone: 'purple' },
    ],
    milestoneBadge: 'CEFR A2 Cleared · Natural Rhythm',
  },
]

const marqueePhrases = [
  {
    lang: 'EN',
    bn: 'আবহাওয়া আজ বেশ মনোরম।',
    target: 'The weather is quite pleasant today.',
  },
  {
    lang: 'DE',
    bn: 'আমি কি জানালার পাশে বসতে পারি?',
    target: 'Kann ich bitte am Fenster sitzen?',
  },
  {
    lang: 'ES',
    bn: 'সময় পেলে আমি অবশ্যই আসব।',
    target: 'Iré sin duda en cuanto tenga tiempo.',
  },
  {
    lang: 'EN',
    bn: 'ব্যাপারটা যতটা সহজ মনে হয়, ততটা নয়।',
    target: 'It isn’t quite as simple as it sounds.',
  },
  {
    lang: 'DE',
    bn: 'দয়া করে আরেকটু ধীরে বলবেন কি?',
    target: 'Könnten Sie bitte etwas langsamer sprechen?',
  },
  {
    lang: 'ES',
    bn: 'এই বইটি আমার চিন্তাভাবনা বদলে দিয়েছে।',
    target: 'Este libro cambió mi forma de pensar.',
  },
] as const

const languageSpotlights = [
  {
    code: 'en',
    name: 'English',
    bengaliName: 'ইংরেজি',
    flag: '🇬🇧',
    sampleBengali: 'আমাদের মিটিংটি বিকেল চারটায় শুরু হবে।',
    sampleTarget: 'Our meeting starts at four in the afternoon.',
    highlights: ['Phrasal fluency', 'Workplace clarity', 'Prepositions & tense'],
    note: 'Turn passive reading knowledge into confident spontaneous English speech.',
  },
  {
    code: 'de',
    name: 'German',
    bengaliName: 'জার্মান · Deutsch',
    flag: '🇩🇪',
    sampleBengali: 'আমি আগামী সপ্তাহে বার্লিনে যাচ্ছি।',
    sampleTarget: 'Nächste Woche fahre ich nach Berlin.',
    highlights: ['Clause word order', 'Cases & articles', 'Modal expressions'],
    note: 'Master verb placement, formal register, and natural spoken cadence aloud.',
  },
  {
    code: 'es',
    name: 'Spanish',
    bengaliName: 'স্প্যানিশ · Español',
    flag: '🇪🇸',
    sampleBengali: 'তুমি কি এই শহরের ভালো একটা ক্যাফে জানো?',
    sampleTarget: '¿Conoces una buena cafetería por aquí?',
    highlights: ['Conversational rhythm', 'Verb conjugation', 'Subjunctive nuance'],
    note: 'Build crisp, expressive sentences that flow smoothly in everyday conversation.',
  },
] as const

const evaluationDimensions = [
  {
    id: 'accuracy',
    label: 'Accuracy',
    bengaliLabel: 'অর্থের যথার্থতা',
    tone: 'rose',
    sampleScore: 95,
    summary: 'Checks whether your spoken translation preserves every key detail, participant, tense, and nuance from the Bengali prompt.',
    examplePrompt: 'আমি গতকালই চিঠিটা পাঠিয়ে দিয়েছি।',
    exampleDiagnostic: 'Preserving “গতকালই” with past completion (“I already sent the letter yesterday”) earns top semantic fidelity.',
  },
  {
    id: 'grammar',
    label: 'Grammar',
    bengaliLabel: 'ব্যাকরণগত শুদ্ধতা',
    tone: 'gold',
    sampleScore: 91,
    summary: 'Evaluates your sentence structure, verb forms, prepositions, word order, and agreement independently of wording choices.',
    examplePrompt: 'সে আসার আগেই আমরা কাজ শেষ করেছিলাম।',
    exampleDiagnostic: 'Clean sequence of tenses (“We had finished before she arrived”) keeps clause boundaries sharp.',
  },
  {
    id: 'naturalness',
    label: 'Naturalness',
    bengaliLabel: 'স্বাভাবিক প্রকাশভঙ্গি',
    tone: 'gold',
    sampleScore: 89,
    summary: 'Looks beyond literal word-for-word translation to measure whether native speakers would actually phrase the idea that way.',
    examplePrompt: 'ব্যাপারটা নিয়ে এত চিন্তা করার কিছু নেই।',
    exampleDiagnostic: 'Saying “There’s no need to stress over it” sounds organic compared with stiff literal phrasing.',
  },
  {
    id: 'fluency',
    label: 'Fluency',
    bengaliLabel: 'সাবলীল উচ্চারণ ও গতি',
    tone: 'purple',
    sampleScore: 93,
    summary: 'Assesses spoken rhythm, clarity, pacing, and confidence directly from your live audio recording.',
    examplePrompt: 'যদি বৃষ্টি থামে, আমরা হাঁটতে বেরোব।',
    exampleDiagnostic: 'Steady pacing with natural phrase grouping signals confident oral recall under timed pressure.',
  },
] as const

const cefrLadder: ReadonlyArray<{
  level: CefrLevel
  title: string
  seconds: number
  ratio: number
  desc: string
}> = [
  { level: 'A1', title: 'Foundations', seconds: 15, ratio: 34, desc: 'Short greetings, daily actions & crisp essentials' },
  { level: 'A2', title: 'Everyday Life', seconds: 20, ratio: 46, desc: 'Routines, cafés, errands & familiar stories' },
  { level: 'B1', title: 'Conversation', seconds: 30, ratio: 58, desc: 'Opinions, plans, reasons & connected clauses' },
  { level: 'B2', title: 'Fluency', seconds: 40, ratio: 72, desc: 'Workplace debate, hypotheticals & nuance' },
  { level: 'C1', title: 'Precision', seconds: 50, ratio: 86, desc: 'Subtle tone, persuasion & complex arguments' },
  { level: 'C2', title: 'Mastery', seconds: 60, ratio: 100, desc: 'Philosophical register & idiomatic agility' },
]

const methodSteps = [
  {
    number: '01',
    phase: 'Stimulus',
    railLabel: 'Pick & read prompt',
    title: 'Read the prompt',
    description: 'Select a real-world topic and A1–C2 level, then read the Bangla sentence you’ll translate.',
    image: readIllustration,
    specs: ['25 curated topics', 'A1–C2 Bangla prompts'],
  },
  {
    number: '02',
    phase: 'Voice Capture',
    railLabel: 'Speak before zero',
    title: 'Say it out loud',
    description: 'Tap Record Answer, deliver your spoken translation naturally, and submit before time runs out.',
    image: recordIllustration,
    specs: ['15s–60s calibrated timer', 'Live audio capture'],
  },
  {
    number: '03',
    phase: 'Diagnostics',
    railLabel: 'Review & refine',
    title: 'Review your feedback',
    description: 'Inspect your detected speech, four metric scores, and native-sounding model alternatives.',
    image: reviewIllustration,
    specs: ['4 independent metrics', 'Native audio models'],
  },
] as const

const featuredTopics = [
  { slug: 'everyday-conversations', description: 'Talk about routines, family, and everyday experiences.' },
  { slug: 'restaurants-cafes', description: 'Practise speaking about meals, preferences, and eating out.' },
  { slug: 'work-business', description: 'Discuss teamwork, decisions, and workplace challenges.' },
  { slug: 'travel', description: 'Handle directions, transit plans, and unexpected detours abroad.' },
  { slug: 'debate-reasoning', description: 'Frame balanced viewpoints and defend a clear stance.' },
  { slug: 'conditional-hypothetical', description: 'Explore possibilities, what-ifs, and things you would do differently.' },
] as const

const demoLevelScores: ReadonlyArray<readonly [CefrLevel, number]> = [
  ['A1', 96], ['A2', 88], ['B1', 79], ['B2', 70], ['C1', 62], ['C2', 54],
]

const demoSkillScores = [
  ['Accuracy', 91], ['Grammar', 82], ['Naturalness', 76], ['Fluency', 87],
] as const

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function useScrollReveal<T extends HTMLElement>(ref: RefObject<T | null>) {
  const [isVisible, setIsVisible] = useState(
    () => typeof IntersectionObserver === 'undefined' || prefersReducedMotion(),
  )

  useEffect(() => {
    if (isVisible) return
    const node = ref.current
    if (!node) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -36px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref, isVisible])

  return isVisible
}

export function HomePage() {
  const { user } = useAuth()
  const activeLanguage = user && hasBengaliPractice(user) ? user.target_language.name : null
  const activeLanguageCode = user && hasBengaliPractice(user) ? user.target_language.code : null

  const [activeDemoIndex, setActiveDemoIndex] = useState(0)
  const [isDemoPaused, setIsDemoPaused] = useState(false)
  const [activeDimensionId, setActiveDimensionId] = useState<string>(evaluationDimensions[0].id)

  const methodRef = useRef<HTMLElement | null>(null)
  const languagesRef = useRef<HTMLElement | null>(null)
  const rubricRef = useRef<HTMLElement | null>(null)
  const discoveryRef = useRef<HTMLElement | null>(null)
  const progressRef = useRef<HTMLElement | null>(null)
  const ctaRef = useRef<HTMLElement | null>(null)

  const isMethodVisible = useScrollReveal(methodRef)
  const isLanguagesVisible = useScrollReveal(languagesRef)
  const isRubricVisible = useScrollReveal(rubricRef)
  const isDiscoveryVisible = useScrollReveal(discoveryRef)
  const isProgressVisible = useScrollReveal(progressRef)
  const isCtaVisible = useScrollReveal(ctaRef)

  useEffect(() => {
    if (isDemoPaused || prefersReducedMotion()) return
    const timer = window.setInterval(() => {
      setActiveDemoIndex((prev) => (prev + 1) % heroDemos.length)
    }, 6000)
    return () => window.clearInterval(timer)
  }, [isDemoPaused])

  const activeDemo = heroDemos[activeDemoIndex]
  const activeDimension = evaluationDimensions.find((item) => item.id === activeDimensionId) ?? evaluationDimensions[0]

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <HomeSkyAnimations />
        <div className="home-hero-inner">
          <div className="home-hero-content">
            <p className="eyebrow home-hero-kicker hero-entrance hero-entrance--1">
              <span className="badge-dot" aria-hidden="true" />
              Speaking practice for Bengali speakers
            </p>
            <h1 id="home-title" className="hero-entrance hero-entrance--2">
              Turn the language you know into <span>language you speak effortlessly.</span>
            </h1>
            <p className="home-hero-copy hero-entrance hero-entrance--3">
              Read a sentence in Bangla, then record your translation in English, German, or
              Spanish before the clock runs out. Get instant spoken diagnostics and see exactly what to refine next.
            </p>
            <div className="home-hero-actions hero-entrance hero-entrance--4">
              <Link className="button home-primary-action button-sheen" to={practiceEntryPath(user)}>
                {user ? 'Continue practising' : 'Start practising'} <span aria-hidden="true">→</span>
              </Link>
              <Link className="button secondary" to="/topics">
                Browse 25 topics
              </Link>
            </div>
            <ul className="home-hero-perks hero-entrance hero-entrance--5">
              <li>
                <span className="perk-icon"><TimerPulseIcon /></span>
                Timed recall drills
              </li>
              <li>
                <span className="perk-icon"><MicIcon /></span>
                AI voice &amp; speech feedback
              </li>
              <li>
                <span className="perk-icon"><TrendUpIcon /></span>
                Full A1–C2 progression
              </li>
            </ul>
          </div>

          <div
            className="hero-visual-stage hero-entrance hero-entrance--stage"
            onMouseEnter={() => setIsDemoPaused(true)}
            onMouseLeave={() => setIsDemoPaused(false)}
            onFocusCapture={() => setIsDemoPaused(true)}
            onBlurCapture={() => setIsDemoPaused(false)}
          >
            <div className="hero-visual-glow" aria-hidden="true" />
            <div className="hero-orbit-ring hero-orbit-ring--outer" aria-hidden="true" />
            <div className="hero-orbit-ring hero-orbit-ring--inner" aria-hidden="true" />

            <div className="hero-preview-shell">
              <div className="preview-orbit-chip" aria-hidden="true">
                <span className="preview-orbit-chip-icon"><TimerPulseIcon /></span>
                <span>15s–60s Calibrated Timer</span>
              </div>

              <div className="hero-preview-card">
                <div className="preview-card-header">
                  <div className="preview-crossfade-stack preview-language-stack">
                    {heroDemos.map((demo, index) => {
                      const isActive = index === activeDemoIndex
                      return (
                        <div
                          key={demo.code}
                          className={`preview-language-tag preview-crossfade-slot${isActive ? ' is-active' : ''}`}
                          aria-hidden={!isActive}
                        >
                          <span className="preview-flag" aria-hidden="true">{demo.flag}</span>
                          <span>{demo.languageLabel} · {demo.levelBadge}</span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="preview-header-right">
                    <div
                      className="preview-demo-switcher"
                      role="group"
                      aria-label="Preview practice language"
                      style={{ '--active-demo-index': activeDemoIndex } as CSSProperties}
                    >
                      <span className="preview-demo-pill" aria-hidden="true" />
                      {heroDemos.map((demo, index) => (
                        <button
                          key={demo.code}
                          type="button"
                          className={`preview-lang-chip${index === activeDemoIndex ? ' is-active' : ''}`}
                          aria-pressed={index === activeDemoIndex}
                          onClick={() => setActiveDemoIndex(index)}
                        >
                          {demo.code.toUpperCase()}
                        </button>
                      ))}
                    </div>
                    <div className="preview-wave-indicator" aria-hidden="true">
                      <span className="soundwave-bar" />
                      <span className="soundwave-bar" />
                      <span className="soundwave-bar" />
                      <span className="soundwave-bar" />
                      <span className="soundwave-bar" />
                    </div>
                  </div>
                </div>

                <div className="preview-crossfade-stack preview-stage-grid">
                  {heroDemos.map((demo, index) => {
                    const isActive = index === activeDemoIndex
                    return (
                      <div
                        key={demo.code}
                        className={`preview-slide preview-crossfade-slot${isActive ? ' is-active' : ''}`}
                        aria-hidden={!isActive}
                      >
                        <p className="preview-prompt-label">Spoken Translation Prompt</p>
                        <h2 className="preview-bengali-prompt" lang="bn">
                          {demo.bengaliPrompt}
                        </h2>

                        <div className="preview-speech-bubble">
                          <div className="preview-mic-wrap" aria-hidden="true">
                            <span className="preview-mic-ripple" />
                            <div className="preview-mic-icon"><MicIcon /></div>
                          </div>
                          <p className="preview-speech-text" lang={demo.code}>
                            &ldquo;{demo.spokenAnswer}&rdquo;
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="preview-score-box">
                  <div className="preview-score-header">
                    <span>AI Diagnostics</span>
                    <div className="preview-crossfade-stack preview-overall-stack">
                      {heroDemos.map((demo, index) => {
                        const isActive = index === activeDemoIndex
                        return (
                          <span
                            key={demo.code}
                            className={`preview-overall-score preview-crossfade-slot${isActive ? ' is-active' : ''}`}
                            aria-hidden={!isActive}
                          >
                            {demo.overall}%
                          </span>
                        )
                      })}
                    </div>
                  </div>
                  <div className="preview-score-grid">
                    {activeDemo.metrics.map((metric, idx) => (
                      <div className={`preview-score-item preview-score-item--${metric.tone}`} key={metric.label}>
                        <small>{metric.label}</small>
                        <strong>{metric.score}%</strong>
                        <span className="preview-mini-track" aria-hidden="true">
                          <span
                            className={`preview-mini-fill preview-mini-fill--${metric.tone}`}
                            style={{
                              transform: `scaleX(${metric.score / 100})`,
                              transitionDelay: `${idx * 45}ms`,
                            }}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="preview-floating-pill">
                <span className="floating-pill-icon" aria-hidden="true"><SparkleBadgeIcon /></span>
                <div className="preview-crossfade-stack preview-pill-stack">
                  {heroDemos.map((demo, index) => {
                    const isActive = index === activeDemoIndex
                    return (
                      <span
                        key={demo.code}
                        className={`preview-pill-label preview-crossfade-slot${isActive ? ' is-active' : ''}`}
                        aria-hidden={!isActive}
                      >
                        {demo.milestoneBadge}
                      </span>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
          <span className="home-hero-location">Mount Fuji, Japan</span>
        </div>
      </section>

      {/* Continuous Animated Script & Translation Flight Ribbon */}
      <div className="home-marquee" aria-label="Sample Bengali to target language translations">
        <div className="home-marquee-track">
          {[0, 1].map((dupIndex) => (
            <ul className="home-marquee-list" aria-hidden={dupIndex === 1} key={dupIndex}>
              {marqueePhrases.map((phrase) => (
                <li className="home-marquee-item" key={`${dupIndex}-${phrase.lang}-${phrase.target}`}>
                  <span className={`marquee-lang-pill marquee-lang-pill--${phrase.lang.toLowerCase()}`}>{phrase.lang}</span>
                  <span className="marquee-bn" lang="bn">{phrase.bn}</span>
                  <span className="marquee-arrow" aria-hidden="true">→</span>
                  <span className="marquee-target" lang={phrase.lang.toLowerCase()}>{phrase.target}</span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>

      <section
        ref={methodRef}
        className={`home-method home-section home-reveal${isMethodVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-method-title"
      >
        <div className="home-method-heading">
          <div className="home-method-title-block">
            <p className="eyebrow">How it works</p>
            <h2 id="home-method-title">Read it. Say it. Refine it.</h2>
            <p className="home-section-lead">
              Every drill takes under a minute, training direct recall from Bengali thought to spoken voice.
            </p>
          </div>
          <div className="home-method-summary">
            <span className="method-summary-icon" aria-hidden="true"><TimerPulseIcon /></span>
            <div>
              <strong>3-step workflow</strong>
              <small>15s–60s timed drills · instant AI review</small>
            </div>
          </div>
        </div>

        {/* Dedicated horizontal workflow rail above cards */}
        <div className="home-process-rail" aria-hidden="true">
          {methodSteps.map((step, index) => (
            <div className="process-rail-segment" key={step.number}>
              <div className="process-rail-node">
                <span className="process-rail-num">{step.number}</span>
                <div className="process-rail-text">
                  <strong>{step.phase}</strong>
                  <small>{step.railLabel}</small>
                </div>
              </div>
              {index < methodSteps.length - 1 && (
                <div className="process-rail-connector">
                  <span className="process-rail-line" />
                  <span className="process-rail-arrow">→</span>
                </div>
              )}
            </div>
          ))}
        </div>

        <ol className="home-steps">
          {methodSteps.map((step, index) => (
            <li key={step.number} style={{ '--stagger': `${index * 110}ms` } as CSSProperties}>
              <article className="home-step-card">
                <div className="home-step-header">
                  <span className="home-step-pill">STEP {step.number}</span>
                  <span className="home-step-phase">{step.phase}</span>
                </div>
                <div className="home-step-media">
                  <img src={step.image} alt="" width="640" height="427" loading="lazy" decoding="async" />
                </div>
                <div className="home-step-copy">
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </div>
                <ul className="home-step-specs">
                  {step.specs.map((spec) => (
                    <li key={spec}>{spec}</li>
                  ))}
                </ul>
              </article>
            </li>
          ))}
        </ol>
      </section>

      {/* Supported Languages Showcase */}
      <section
        ref={languagesRef}
        className={`home-language-showcase home-section home-reveal${isLanguagesVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-tracks-title"
      >
        <div className="home-discovery-heading">
          <div>
            <p className="eyebrow">Bengali → Target Languages</p>
            <h2 id="home-tracks-title">Three languages. Real-world expression.</h2>
            <p>Each track is crafted around the exact grammar traps and idioms Bengali speakers face when thinking aloud.</p>
          </div>
          <Link className="button secondary" to={practiceEntryPath(user)}>
            Open language setup <span aria-hidden="true">→</span>
          </Link>
        </div>

        <ul className="home-spotlight-grid">
          {languageSpotlights.map((lang, index) => {
            const isActiveTrack = activeLanguageCode === lang.code
            return (
              <li key={lang.code} style={{ '--stagger': `${index * 95}ms` } as CSSProperties}>
                <Link
                  className={`home-spotlight-card home-spotlight-card--${lang.code}${isActiveTrack ? ' is-active-track' : ''}`}
                  to={practiceExercisesPath(lang.code)}
                >
                  <span className="spotlight-petal" aria-hidden="true"><BotanicalPetalIcon /></span>
                  <div className="home-spotlight-top">
                    <div className="home-spotlight-identity">
                      <span className="home-spotlight-flag" aria-hidden="true">{lang.flag}</span>
                      <div>
                        <h3>{lang.name}</h3>
                        <p className="home-spotlight-bn" lang="bn">{lang.bengaliName}</p>
                      </div>
                    </div>
                    <span className="spotlight-level-tag">
                      {isActiveTrack ? 'Active' : 'A1–C2'}
                    </span>
                  </div>

                  <p className="home-spotlight-note">{lang.note}</p>

                  <div className="home-spotlight-example">
                    <span className="example-pair-bn" lang="bn">{lang.sampleBengali}</span>
                    <span className="example-pair-target" lang={lang.code}>“{lang.sampleTarget}”</span>
                  </div>

                  <div className="home-spotlight-footer">
                    <div className="home-spotlight-tags">
                      {lang.highlights.map((tag) => (
                        <span key={tag}>{tag}</span>
                      ))}
                    </div>
                    <span className="card-arrow spotlight-arrow" aria-hidden="true">→</span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      {/* Four Diagnostic Metrics & A1-C2 Timing Ladder */}
      <section
        ref={rubricRef}
        className={`home-rubric home-section home-reveal${isRubricVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-rubric-title"
      >
        <div className="home-rubric-intro">
          <p className="eyebrow">Precision Diagnostics</p>
          <h2 id="home-rubric-title">Scored like a human examiner, paced for real life.</h2>
          <p>
            Instead of a single pass/fail badge, Habitus scores every spoken attempt independently across four speech dimensions and six CEFR stages.
          </p>
        </div>

        <div className="home-rubric-grid">
          <div className="home-rubric-card home-dimensions-panel">
            <div className="rubric-card-head">
              <span className="rubric-icon-pill" aria-hidden="true"><CompassTargetIcon /></span>
              <div>
                <p className="chart-kicker">Interactive rubric</p>
                <h3>Four speaking metrics</h3>
              </div>
            </div>

            <div className="dimension-selector" role="tablist" aria-label="Speaking evaluation dimensions">
              {evaluationDimensions.map((dim) => (
                <button
                  key={dim.id}
                  type="button"
                  role="tab"
                  aria-selected={dim.id === activeDimension.id}
                  className={`dimension-tab dimension-tab--${dim.tone}${dim.id === activeDimension.id ? ' is-active' : ''}`}
                  onClick={() => setActiveDimensionId(dim.id)}
                >
                  <span>{dim.label}</span>
                  <strong>{dim.sampleScore}%</strong>
                </button>
              ))}
            </div>

            <div className={`dimension-detail-box dimension-detail-box--${activeDimension.tone}`} key={activeDimension.id} role="tabpanel">
              <div className="dimension-detail-header">
                <div>
                  <h4>{activeDimension.label}</h4>
                  <span className="dimension-bn-sub" lang="bn">{activeDimension.bengaliLabel}</span>
                </div>
                <span className="dimension-score-pill">{activeDimension.sampleScore} / 100</span>
              </div>
              <p className="dimension-summary">{activeDimension.summary}</p>
              <div className="dimension-tip-box">
                <small lang="bn">“{activeDimension.examplePrompt}”</small>
                <p>{activeDimension.exampleDiagnostic}</p>
              </div>
            </div>
          </div>

          <div className="home-rubric-card home-cefr-ladder-panel">
            <div className="rubric-card-head">
              <span className="rubric-icon-pill" aria-hidden="true"><TimerPulseIcon /></span>
              <div>
                <p className="chart-kicker">Timed response pressure</p>
                <h3>Full A1–C2 CEFR ladder</h3>
              </div>
            </div>

            <ol className="cefr-ladder-list">
              {cefrLadder.map((step, idx) => (
                <li
                  key={step.level}
                  className={`cefr-ladder-row level-${step.level.toLowerCase()}`}
                  style={{ '--stagger': `${idx * 75}ms` } as CSSProperties}
                >
                  <span className="level-badge">{step.level}</span>
                  <div className="cefr-ladder-copy">
                    <div className="cefr-ladder-title-row">
                      <strong>{step.title}</strong>
                      <span className="cefr-time-chip">{step.seconds}s limit</span>
                    </div>
                    <p>{step.desc}</p>
                    <span className="cefr-ladder-track" aria-hidden="true">
                      <span className="cefr-ladder-fill" style={{ '--target-ratio': `${step.ratio}%` } as CSSProperties} />
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section
        ref={discoveryRef}
        className={`home-discovery home-section home-reveal${isDiscoveryVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-topics-title"
      >
        <div className="home-discovery-heading">
          <div>
            <p className="eyebrow">25 Curated Situations</p>
            <h2 id="home-topics-title">Find something you want to talk about</h2>
            <p>Choose a situation or a skill, then filter by the level you want to practise.</p>
          </div>
          <Link className="button secondary" to="/topics">View all topics <span aria-hidden="true">→</span></Link>
        </div>
        <ul className="home-topic-grid home-topic-grid--expanded">
          {featuredTopics.map(({ slug, description }, index) => {
            const topic = topics.find((item) => item.slug === slug)
            if (!topic) return null
            return (
              <li key={slug} style={{ '--stagger': `${index * 70}ms` } as CSSProperties}>
                <Link className="topic-card home-topic-card" to={`/practice?${new URLSearchParams({ topic: slug })}`}>
                  <TopicIllustration slug={slug} />
                  <div className="home-topic-caption">
                    <h3>{topic.name} <span aria-hidden="true">→</span></h3>
                    <p>{description}</p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section
        ref={progressRef}
        className={`home-progress home-section home-reveal${isProgressVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-progress-title"
      >
        <span className="progress-ambient-plane" aria-hidden="true"><PaperPlaneIcon /></span>
        <div className="home-progress-copy">
          <p className="eyebrow">Personal Analytics</p>
          <h2 id="home-progress-title">See where to focus next</h2>
          <p>With an account, Habitus saves your latest valid result for each exercise. Use your dashboard to see which skills or levels could use more practice.</p>
          {user ? (
            <Link className="button button-sheen" to="/profile">Open your dashboard <span aria-hidden="true">→</span></Link>
          ) : (
            <div className="home-access-card">
              <span className="home-access-icon"><ExerciseLockIcon /></span>
              <div>
                <h3>Sign in to unlock every exercise</h3>
                <p>Guests can try public sample exercises right away.</p>
                <div className="home-access-actions">
                  <Link className="button" to="/register">Create an account</Link>
                  <Link className="button secondary" to="/login">Sign in <span aria-hidden="true">→</span></Link>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="home-progress-details">
          <p className="eyebrow home-demo-label">Dashboard preview</p>
          <div>
            <h3>Performance by level</h3>
            <ul className="home-demo-levels" aria-label="Example scores by CEFR level">
              {demoLevelScores.map(([level, score], idx) => (
                <li className={`level-${level.toLowerCase()}`} key={level}>
                  <span className="home-demo-level-name">{level}</span>
                  <strong>{score}%</strong>
                  <span className="home-demo-column-track" aria-hidden="true">
                    <span
                      className="home-demo-column-fill"
                      style={{
                        height: `${score}%`,
                        transitionDelay: `${idx * 75}ms`,
                      }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Four speaking metrics</h3>
            <ul className="home-demo-skills" aria-label="Example scores by speaking metric">
              {demoSkillScores.map(([skill, score], idx) => (
                <li key={skill}>
                  <span>{skill}</span>
                  <span className="home-demo-skill-track" aria-hidden="true">
                    <span
                      className="home-demo-skill-fill"
                      style={{
                        width: `${score}%`,
                        transitionDelay: `${idx * 85}ms`,
                      }}
                    />
                  </span>
                  <strong>{score}%</strong>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Practice history</h3>
            <div className="home-demo-result">
              <span className="level-badge level-a2">A2</span>
              <div className="home-demo-result-details">
                <span>A fully booked restaurant</span>
                <time dateTime="2026-11-28T19:45:00+06:00">Nov 28, 2026 · 7:45 PM</time>
              </div>
              <div className="home-demo-result-summary">
                <strong>88%</strong>
                <span>View details</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        ref={ctaRef}
        className={`home-languages home-section home-reveal${isCtaVisible ? ' is-revealed' : ''}`}
        aria-labelledby="home-languages-title"
      >
        <div className="home-cta-orbital" aria-hidden="true">
          <span className="cta-ring cta-ring--one" />
          <span className="cta-ring cta-ring--two" />
          <span className="cta-petal cta-petal--one"><BotanicalPetalIcon /></span>
          <span className="cta-petal cta-petal--two"><BotanicalPetalIcon /></span>
        </div>
        <div className="home-language-copy">
          <p className="eyebrow">Ready when you are</p>
          <h2 id="home-languages-title">{activeLanguage ? 'Pick up where you left off' : 'Choose what you want to speak'}</h2>
          <p>Start with a Bangla prompt, beat the timer aloud, and get immediate feedback in the language you’re learning.</p>
        </div>
        <div className="home-language-action">
          {activeLanguage ? (
            <div className="home-current-language">
              <span className="home-language-monogram" aria-hidden="true">{user?.target_language.code.toUpperCase()}</span>
              <div className="home-current-language-name">
                <span>Practice language</span>
                <strong>{activeLanguage}</strong>
              </div>
            </div>
          ) : (
            <div className="home-guest-language-pills" aria-hidden="true">
              <span>🇬🇧 English</span>
              <span>🇩🇪 German</span>
              <span>🇪🇸 Spanish</span>
            </div>
          )}
          <Link className="button button-sheen" to={practiceEntryPath(user)}>
            {activeLanguage ? 'Continue practising' : 'Choose a language'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
