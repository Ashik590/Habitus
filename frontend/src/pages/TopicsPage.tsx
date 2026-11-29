import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { TopicIllustration } from '../components/TopicIllustration'
import { topics } from '../lib/topics'

export function TopicsPage() {
  const { user, isInitializing } = useAuth()
  const { state } = useLocation()
  const guestPair = state as { sourceCode?: string; targetCode?: string } | null

  const practicePath = user
    ? `/practice/${user.native_language.code}/${user.target_language.code}/exercises`
    : !isInitializing && guestPair?.sourceCode && guestPair.targetCode
      ? `/practice/${encodeURIComponent(guestPair.sourceCode)}/${encodeURIComponent(guestPair.targetCode)}/exercises`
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
        {topics.map((topic) => (
          <li key={topic.slug}>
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
