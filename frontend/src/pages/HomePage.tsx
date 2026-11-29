import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ExerciseLockIcon } from '../components/ExerciseAccessNotice'
import { TopicIllustration } from '../components/TopicIllustration'
import { topics } from '../lib/topics'
import type { CefrLevel } from '../types/api'

const featuredTopics = [
  { slug: 'everyday-conversations', description: 'Talk about routines, family, and everyday experiences.' },
  { slug: 'restaurants-cafes', description: 'Practise speaking about meals and eating out.' },
  { slug: 'work-business', description: 'Discuss teamwork, decisions, and workplace challenges.' },
  { slug: 'conditional-hypothetical', description: 'Explore possibilities, what-ifs, and things you would do differently.' },
] as const

const demoLevelScores: ReadonlyArray<readonly [CefrLevel, number]> = [
  ['A1', 96], ['A2', 88], ['B1', 79], ['B2', 70], ['C1', 62], ['C2', 54],
]

const demoSkillScores = [
  ['Accuracy', 91], ['Grammar', 82], ['Naturalness', 76], ['Fluency', 87],
] as const

export function HomePage() {
  const { user } = useAuth()

  return (
    <div className="home-page">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-inner">
          <div className="home-hero-content">
            <p className="eyebrow home-hero-kicker">
              <span className="badge-dot" aria-hidden="true" />
              Spoken translation practice
            </p>
            <h1 id="home-title">
              Turn the language you know into <span>language you speak effortlessly.</span>
            </h1>
            <p className="home-hero-copy">
              Read a sentence in a language you know, then record your translation in the language
              you’re learning. Get feedback on what you said and see what to work on next.
            </p>
            <div className="home-hero-actions">
              <Link className="button home-primary-action" to="/practice">
                {user ? 'Continue practising' : 'Start practising'} <span aria-hidden="true">→</span>
              </Link>
              <Link className="button secondary" to="/topics">
                Browse topics
              </Link>
            </div>
            <ul className="home-hero-perks">
              <li><span aria-hidden="true">⚡</span> Timed recall drills</li>
              <li><span aria-hidden="true">🎙</span> AI feedback on your recording</li>
              <li><span aria-hidden="true">📈</span> A1–C2 exercises</li>
            </ul>
          </div>

          <div className="hero-visual-stage">
            <div className="hero-visual-glow" aria-hidden="true" />
            <div className="hero-preview-card">
              <div className="preview-card-header">
                <div className="preview-language-tag">
                  <span style={{ fontSize: '1.4rem' }}>🇬🇧</span>
                  <span>English · Speaking A2</span>
                </div>
                <div className="preview-wave-indicator" aria-hidden="true">
                  <span className="soundwave-bar" />
                  <span className="soundwave-bar" />
                  <span className="soundwave-bar" />
                  <span className="soundwave-bar" />
                  <span className="soundwave-bar" />
                </div>
              </div>

              <p className="preview-prompt-label">Spoken Translation Prompt</p>
              <h2 className="preview-bengali-prompt" lang="bn">
                আমি প্রতিদিন সকালে নতুন শব্দ শিখি এবং কথা বলার অভ্যাস করি।
              </h2>

              <div className="preview-speech-bubble">
                <div className="preview-mic-icon">🎙</div>
                <p className="preview-speech-text">
                  &ldquo;I learn new words every morning and practice speaking.&rdquo;
                </p>
              </div>

              <div className="preview-score-box">
                <div className="preview-score-header">
                  <span>AI Diagnostics</span>
                  <span className="preview-overall-score">96%</span>
                </div>
                <div className="preview-score-grid">
                  <div className="preview-score-item">
                    <small>Accuracy</small>
                    <strong>98%</strong>
                  </div>
                  <div className="preview-score-item">
                    <small>Fluency</small>
                    <strong>94%</strong>
                  </div>
                  <div className="preview-score-item">
                    <small>Grammar</small>
                    <strong>97%</strong>
                  </div>
                  <div className="preview-score-item">
                    <small>Naturalness</small>
                    <strong>95%</strong>
                  </div>
                </div>
              </div>

              <div className="preview-floating-pill">
                <span>🎉</span>
                <span>CEFR A2 Cleared · Spoken Fluency</span>
              </div>
            </div>
          </div>
          <span className="home-hero-location">Mount Fuji, Japan</span>
        </div>
      </section>

      <section className="home-method home-section" aria-labelledby="home-method-title">
        <div className="home-method-heading">
          <p className="eyebrow">How it works</p>
          <h2 id="home-method-title">Read it. Say it. Refine it.</h2>
        </div>
        <ol className="home-steps">
          <li>
            <h3>Read a familiar prompt</h3>
            <p>Pick a topic and level, then read the sentence in your source language.</p>
          </li>
          <li>
            <h3>Translate it out loud</h3>
            <p>Record your answer before the timer runs out.</p>
          </li>
          <li>
            <h3>Learn from the feedback</h3>
            <p>Review what the app heard, check your four skill scores, and try the exercise again.</p>
          </li>
        </ol>
      </section>

      <section className="home-discovery home-section" aria-labelledby="home-topics-title">
        <div className="home-discovery-heading">
          <div>
            <h2 id="home-topics-title">Find something you want to talk about</h2>
            <p>Choose a situation or a skill, then filter by the level you want to practise.</p>
          </div>
          <Link className="button secondary" to="/topics">View all topics <span aria-hidden="true">→</span></Link>
        </div>
        <ul className="home-topic-grid">
          {featuredTopics.map(({ slug, description }) => {
            const topic = topics.find((item) => item.slug === slug)
            if (!topic) return null
            return (
              <li key={slug}>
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

      <section className="home-progress home-section" aria-labelledby="home-progress-title">
        <div className="home-progress-copy">
          <h2 id="home-progress-title">See where to focus next</h2>
          <p>With an account, Habitus saves your latest valid result for each exercise. Use your dashboard to see which skills or levels could use more practice.</p>
          {user ? (
            <Link className="button" to="/profile">Open your dashboard <span aria-hidden="true">→</span></Link>
          ) : (
            <div className="home-access-card">
              <span className="home-access-icon"><ExerciseLockIcon /></span>
              <div>
                <h3>Sign in to unlock every exercise</h3>
                <p>Guests can try sample exercises.</p>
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
              {demoLevelScores.map(([level, score]) => (
                <li className={`level-${level.toLowerCase()}`} key={level}>
                  <span className="home-demo-level-name">{level}</span>
                  <strong>{score}%</strong>
                  <span className="home-demo-column-track" aria-hidden="true">
                    <span style={{ height: `${score}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Four speaking metrics</h3>
            <ul className="home-demo-skills" aria-label="Example scores by speaking metric">
              {demoSkillScores.map(([skill, score]) => (
                <li key={skill}>
                  <span>{skill}</span>
                  <span className="home-demo-skill-track" aria-hidden="true">
                    <span style={{ width: `${score}%` }} />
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

      <section className="home-languages home-section" aria-labelledby="home-languages-title">
        <div className="home-language-copy">
          <p className="eyebrow">Your practice direction</p>
          <h2 id="home-languages-title">{user ? 'Pick up where you left off' : 'Choose a language pair'}</h2>
          <p>Begin with a language you understand, then practise expressing the same thought in one you want to speak.</p>
        </div>
        <div className="home-language-action">
          <div className="language-direction" aria-label={user ? 'Saved practice direction' : 'Example practice direction'}>
            <div>
              <span>From</span>
              <strong lang={user ? undefined : 'bn'}>{user?.native_language.name ?? 'বাংলা'}</strong>
            </div>
            <span className="language-direction-arrow">→</span>
            <div>
              <span>To</span>
              <strong>{user?.target_language.name ?? 'English'}</strong>
            </div>
          </div>
          <Link className="button" to="/practice">
            {user ? 'Open your exercises' : 'Choose your languages'} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>
    </div>
  )
}
