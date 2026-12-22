import { useMemo, useState } from 'react';
import {
  UilAngleDown,
  UilAngleRight,
  UilBookOpen,
  UilCalendarAlt,
  UilListUl,
  UilRobot,
  UilSearch,
  UilSlidersV,
  UilTimes,
  UilWallet,
} from '@iconscout/react-unicons';
import { FAQ_ITEMS, HELP_TOPICS } from '../../data/helpContent';
import ContactSupportDialog from './ContactSupportDialog';
import '../../styles/help-center.css';

const TOPIC_ICONS = {
  'getting-started': UilBookOpen,
  tasks: UilListUl,
  budget: UilWallet,
  calendar: UilCalendarAlt,
  assistant: UilRobot,
  account: UilSlidersV,
};

export default function HelpCenter() {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState(null);
  const [expanded, setExpanded] = useState({});
  const [supportOpen, setSupportOpen] = useState(false);

  const normalized = query.trim().toLowerCase();
  const activeTopic = HELP_TOPICS.find((item) => item.id === topic);

  const topics = useMemo(
    () => HELP_TOPICS.filter((item) => !normalized || `${item.title} ${item.text}`.toLowerCase().includes(normalized)),
    [normalized],
  );
  const questions = useMemo(
    () => FAQ_ITEMS.filter((item) => (
      (!topic || item.topics.includes(topic))
      && (!normalized || `${item.question} ${item.answer}`.toLowerCase().includes(normalized))
    )),
    [normalized, topic],
  );

  function toggleQuestion(id) {
    setExpanded((current) => ({ ...current, [id]: !current[id] }));
  }

  return (
    <>
      <div className="hc-search">
        <UilSearch size="18" />
        <input
          type="search"
          value={query}
          placeholder="Search for help..."
          aria-label="Search for help"
          onChange={(event) => setQuery(event.target.value)}
        />
        {query && (
          <button type="button" className="hc-search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
            <UilTimes size="14" />
          </button>
        )}
      </div>

      {topics.length > 0 && (
        <section>
          <h2 className="hc-section-title">Explore help topics</h2>
          <p className="hc-section-sub">Browse guides by area of the workspace.</p>
          <div className="hc-topics">
            {topics.map((item) => {
              const Icon = TOPIC_ICONS[item.id];
              const selected = topic === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={`hc-topic${selected ? ' selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setTopic(selected ? null : item.id)}
                >
                  <span className="hc-topic-icon"><Icon size="18" /></span>
                  <span className="hc-topic-title">{item.title}</span>
                  <span className="hc-topic-text">{item.text}</span>
                  <UilAngleRight className="hc-topic-chevron" size="18" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="hc-card">
        <div className="hc-faq-head">
          <div>
            <h2>Frequently Asked Questions</h2>
            <p className="hc-card-sub">Quick answers to common questions about Avenor.</p>
          </div>
          {activeTopic && (
            <button type="button" className="hc-chip" onClick={() => setTopic(null)}>
              {activeTopic.title}
              <UilTimes size="14" />
            </button>
          )}
        </div>
        {questions.length === 0 ? (
          <p className="hc-empty">
            No answers found{normalized ? ` for “${query.trim()}”` : ''}. Try different words or contact support.
          </p>
        ) : (
          <ul className="hc-faq">
            {questions.map((item) => {
              const open = Boolean(expanded[item.id]);
              return (
                <li className="hc-faq-item" key={item.id}>
                  <button
                    type="button"
                    className="hc-faq-q"
                    aria-expanded={open}
                    aria-controls={`faq-${item.id}`}
                    onClick={() => toggleQuestion(item.id)}
                  >
                    <span>{item.question}</span>
                    <UilAngleDown size="18" />
                  </button>
                  {open && <p id={`faq-${item.id}`} className="hc-faq-a">{item.answer}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="hc-support">
        <div>
          <strong>Still need help?</strong>
          <p>Tell us what you’re trying to do so we can point you in the right direction.</p>
        </div>
        <button type="button" className="hc-btn primary" onClick={() => setSupportOpen(true)}>
          Contact Support
        </button>
      </section>

      {supportOpen && <ContactSupportDialog onClose={() => setSupportOpen(false)} />}
    </>
  );
}
