import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import {
  sendMessage,
  softDeleteMessage,
  subscribeToMessages,
  buildThreadTree,
} from './lib/classChat'

// Stable colors for non-anonymous avatars derived from author uid.
const AVATAR_PALETTE = [
  { bg: '#C7D2FE', fg: '#4338CA' },
  { bg: '#D1FAE5', fg: '#065F46' },
  { bg: '#FEE2E2', fg: '#991B1B' },
  { bg: '#FCE7F3', fg: '#9D174D' },
  { bg: '#EDE9FE', fg: '#5B21B6' },
  { bg: '#FFEDD5', fg: '#9A3412' },
  { bg: '#FEF3C7', fg: '#92400E' },
  { bg: '#DBEAFE', fg: '#1E40AF' },
]

function colorForUid(uid) {
  if (!uid) return AVATAR_PALETTE[0]
  let hash = 0
  for (let i = 0; i < uid.length; i++) hash = (hash * 31 + uid.charCodeAt(i)) | 0
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length]
}

function initialsFromName(name) {
  if (!name) return '?'
  const parts = String(name).trim().split(/\s+/)
  if (parts.length === 1) return parts[0][0]?.toUpperCase() || '?'
  return ((parts[0][0] || '') + (parts[parts.length - 1][0] || '')).toUpperCase()
}

function formatTime(ts) {
  if (!ts) return ''
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null
  if (!d) return ''
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

function Toggle({ checked, onChange }) {
  return (
    <div
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex w-10 h-6 rounded-full cursor-pointer transition-colors duration-200 flex-shrink-0 ${checked ? 'bg-purple-600' : 'bg-gray-200'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </div>
  )
}

function AvatarBubble({ msg, size }) {
  if (msg.author?.anonymous) {
    return (
      <div
        className="rounded-full flex items-center justify-center flex-shrink-0"
        style={{ width: size, height: size, backgroundColor: '#E5E7EB' }}
      >
        <svg width={size * 0.48} height={size * 0.48} fill="none" stroke="#9CA3AF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
          <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </div>
    )
  }
  const colors = colorForUid(msg.author?.uid)
  return (
    <div
      className="rounded-full flex items-center justify-center font-bold flex-shrink-0"
      style={{ width: size, height: size, backgroundColor: colors.bg, color: colors.fg, fontSize: Math.round(size * 0.32) }}
    >
      {initialsFromName(msg.author?.name)}
    </div>
  )
}

function AnonymousBadge() {
  return (
    <span style={{ fontSize: 11, backgroundColor: '#F3F4F6', color: '#6B7280', border: '1px solid #E5E7EB', borderRadius: 4, padding: '2px 8px', fontWeight: 600 }}>
      Anonymous
    </span>
  )
}

function ReplyInput({ onSubmit, onCancel }) {
  const [text, setText] = useState('')

  function submit() {
    if (!text.trim()) return
    onSubmit(text.trim())
    setText('')
  }

  return (
    <div className="mt-3 flex items-center gap-2">
      <input
        autoFocus
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onCancel(); }}
        placeholder="Write a reply..."
        className="flex-1 px-3 py-1.5 text-sm border border-gray-200 rounded-lg bg-gray-50 outline-none focus:ring-2 focus:ring-purple-400 focus:border-purple-400"
      />
      <button
        onClick={submit}
        className="px-3 py-1.5 text-xs font-semibold text-white bg-purple-600 hover:bg-purple-700 rounded-lg transition-colors"
      >
        Reply
      </button>
      <button
        onClick={onCancel}
        className="px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
      >
        Cancel
      </button>
    </div>
  )
}

function Message({ msg, depth, currentUid, onReply, onDelete }) {
  const [replying, setReplying] = useState(false)
  const avatarSize = depth === 0 ? 40 : depth === 1 ? 32 : 28
  const isOwn = msg.author?.uid === currentUid && !msg.deleted
  const displayName = msg.author?.anonymous ? 'Anonymous' : msg.author?.name || 'Student'

  function handleReplySubmit(text) {
    onReply(msg.id, text)
    setReplying(false)
  }

  return (
    <div className={depth > 0 ? 'mt-4 pl-4 border-l-2 border-gray-100' : ''}>
      <div className="flex gap-3 group">
        <AvatarBubble msg={msg} size={avatarSize} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-gray-800">{displayName}</span>
              {msg.author?.anonymous && <AnonymousBadge />}
              <span className="flex items-center gap-1 text-xs text-gray-400">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                {formatTime(msg.createdAt) || '…'}
              </span>
            </div>
            {isOwn && (
              <button
                onClick={() => onDelete(msg.id)}
                className="opacity-0 group-hover:opacity-100 p-1 text-gray-300 hover:text-red-500 transition-all rounded"
                title="Delete message"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            )}
          </div>

          <p className={`text-sm leading-relaxed ${msg.deleted ? 'text-gray-400 italic' : 'text-gray-700'}`}>
            {msg.deleted ? 'Message deleted.' : msg.text}
          </p>

          {!msg.deleted && (
            <div className="flex items-center gap-4 mt-2">
              <button
                onClick={() => setReplying((v) => !v)}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-purple-600 transition-colors"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
                </svg>
                Reply
              </button>
              {(msg.replies || []).length > 0 && (
                <span className="text-xs text-gray-400">
                  {msg.replies.length} {msg.replies.length === 1 ? 'reply' : 'replies'}
                </span>
              )}
            </div>
          )}

          {replying && <ReplyInput onSubmit={handleReplySubmit} onCancel={() => setReplying(false)} />}
        </div>
      </div>

      {(msg.replies || []).map((reply) => (
        <Message key={reply.id} msg={reply} depth={depth + 1} currentUid={currentUid} onReply={onReply} onDelete={onDelete} />
      ))}
    </div>
  )
}

export default function ChatPage() {
  const { classCode: rawClassCode } = useParams()
  const classCode = rawClassCode ? decodeURIComponent(rawClassCode) : null
  const { user } = useAuth()

  const [flatMessages, setFlatMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [text, setText] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    if (!classCode) {
      setFlatMessages([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    const unsub = subscribeToMessages(classCode, (msgs, err) => {
      if (err) {
        setError(err)
        setLoading(false)
        return
      }
      setFlatMessages(msgs)
      setLoading(false)
    })
    return unsub
  }, [classCode])

  const threads = useMemo(() => buildThreadTree(flatMessages), [flatMessages])

  function authorPayload() {
    return {
      uid: user?.uid,
      name: user?.displayName || user?.email?.split('@')[0] || 'Student',
      anonymous,
    }
  }

  async function handleSend() {
    if (!classCode || !user || !text.trim() || sending) return
    setSending(true)
    try {
      await sendMessage({ classCode, author: authorPayload(), text, parentId: null })
      setText('')
    } catch (e) {
      setError(e)
    } finally {
      setSending(false)
    }
  }

  async function handleReply(parentId, replyText) {
    if (!classCode || !user) return
    try {
      await sendMessage({ classCode, author: authorPayload(), text: replyText, parentId })
    } catch (e) {
      setError(e)
    }
  }

  async function handleDelete(msgId) {
    if (!classCode) return
    try {
      await softDeleteMessage(classCode, msgId)
    } catch (e) {
      setError(e)
    }
  }

  if (!classCode) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="text-center">
          <p className="text-sm text-gray-500">Pick a class from the sidebar to open its chat.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden min-h-0">
      <div className="flex-1 min-h-0 bg-white rounded-2xl border border-gray-200 shadow-sm flex flex-col overflow-hidden">

        {/* Header */}
        <div className="px-7 py-4 border-b border-gray-100">
          <h1 className="text-base font-semibold text-gray-800">{classCode}</h1>
          <p className="text-xs text-gray-400 mt-0.5">Class chat</p>
        </div>

        {/* Message feed */}
        <div className="flex-1 overflow-y-auto px-7 py-7">
          {loading && (
            <p className="text-sm text-gray-400 animate-pulse">Loading messages…</p>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
              Couldn't load messages: {error.message || String(error)}
            </div>
          )}

          {!loading && !error && threads.length === 0 && (
            <div className="text-center py-12">
              <p className="text-sm text-gray-500">No messages yet.</p>
              <p className="text-xs text-gray-400 mt-1">Be the first to post in {classCode}.</p>
            </div>
          )}

          <div className="flex flex-col gap-7">
            {threads.map((thread) => (
              <Message
                key={thread.id}
                msg={thread}
                depth={0}
                currentUid={user?.uid}
                onReply={handleReply}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </div>

        {/* Anonymous toggle */}
        <div className="px-5 py-3 border-t border-gray-100 flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <div className="flex-1">
            <p className="text-sm font-semibold text-gray-700">Post Anonymously</p>
            <p className="text-xs text-gray-400">Hide your identity</p>
          </div>
          <Toggle checked={anonymous} onChange={setAnonymous} />
        </div>

        {/* Input bar */}
        <div className="px-5 pb-5 pt-3 border-t border-gray-100">
          <div className="flex items-center gap-3 border border-gray-200 rounded-xl px-4 py-3 bg-gray-50">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={`Type a message to ${classCode}...`}
              disabled={sending}
              className="flex-1 bg-transparent border-none outline-none text-sm text-gray-800 placeholder:text-gray-400 disabled:opacity-50"
            />
            <button
              onClick={handleSend}
              disabled={!text.trim() || sending}
              className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors disabled:opacity-40"
              style={{ backgroundColor: '#5B21B6' }}
              onMouseOver={(e) => !e.currentTarget.disabled && (e.currentTarget.style.backgroundColor = '#4C1D95')}
              onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#5B21B6')}
              title={text.trim() ? 'Send message' : 'Type a message first'}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" stroke="#fff" strokeWidth="2.2" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" fill="#fff" stroke="none" />
              </svg>
            </button>
          </div>
          <p className="text-xs text-center text-gray-400 mt-2">
            Press Enter to send. Keep it academic and supportive!
          </p>
        </div>

      </div>
    </div>
  )
}
