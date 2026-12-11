import type { CSSProperties } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { TopicIllustration } from '../components/TopicIllustration'
import { topics } from '../lib/topics'
import { BENGALI_CODE, hasBengaliPractice, practiceExercisesPath } from '../lib/practice'

export function TopicsPage() {
  const { user, isInitializing } = useAuth()
  const { state } = useLocation()
  const guestPair = state as { sourceCode?: string; targetCode?: string } | null

  const practicePath = user && hasBengaliPractice(user)
    ? practiceExercisesPath(user.target_language.code)
    : !user && !isInitializing && guestPair?.sourceCode === BENGALI_CODE && guestPair.targetCode && guestPair.targetCode !== BENGALI_CODE
      ? practiceExercisesPath(guestPair.targetCode)
      : '/practice'

  return (
    <section>
      <div className="page-heading">
        <div>
          <h1>Topics</h1>
          <p className="heading-copy">Choose a topic to find exercises for your next practice session.</p>
        </div>
      </div>
      <ul className="topics-grid">
        {topics.map((topic, index) => (
          <li key={topic.slug} style={{ '--stagger': `${Math.min(index, 11) * 35}ms` } as CSSProperties}>
            <Link className="topic-card" to={`${practicePath}?${new URLSearchParams({ topic: topic.slug })}`}>
              <TopicIllustration slug={topic.slug} />
              <span className="topic-card-caption">
                <span>{topic.name}</span>
                <span className="topic-card-arrow" aria-hidden="true">→</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
