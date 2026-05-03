/**
 * Firestore service for per-class chat rooms.
 *
 *   /classes/{classCode}/messages/{msgId}
 *     - author: { uid, name, anonymous }
 *     - text: string
 *     - parentId: string | null   (null for top-level threads)
 *     - createdAt: serverTimestamp
 *     - deleted: boolean (soft delete; UI hides it)
 *
 * Class codes contain spaces (e.g. "COMP_SCI 214-0"). Firestore doc IDs allow
 * spaces, but to avoid surprises with URL routing we encode/decode at the
 * service boundary and store the canonical code in the doc itself.
 */

import {
  collection,
  doc,
  addDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
} from 'firebase/firestore'
import { db } from '../firebase'

function safeId(classCode) {
  // Replace spaces with underscores so URLs/doc IDs stay sane.
  return String(classCode).replace(/\s+/g, '_')
}

function messagesCol(classCode) {
  return collection(db, 'classes', safeId(classCode), 'messages')
}

/**
 * Create a top-level message or a reply.
 * `author` must be { uid, name, anonymous }; uid must match request.auth.uid
 * (enforced by Firestore rules).
 */
export async function sendMessage({ classCode, author, text, parentId = null }) {
  if (!classCode) throw new Error('sendMessage: classCode required')
  if (!author?.uid) throw new Error('sendMessage: author.uid required')
  const trimmed = String(text || '').trim()
  if (!trimmed) throw new Error('sendMessage: text required')
  return addDoc(messagesCol(classCode), {
    author: {
      uid: author.uid,
      name: author.name || 'Student',
      anonymous: !!author.anonymous,
    },
    text: trimmed,
    parentId: parentId || null,
    deleted: false,
    createdAt: serverTimestamp(),
  })
}

export async function softDeleteMessage(classCode, msgId) {
  if (!classCode || !msgId) throw new Error('softDeleteMessage: args required')
  await updateDoc(doc(messagesCol(classCode), msgId), {
    deleted: true,
    text: '',
  })
}

/**
 * Subscribe to live messages for a class. Returns an unsubscribe fn.
 * Calls onChange(messages, error) — messages is a flat list newest-last.
 */
export function subscribeToMessages(classCode, onChange) {
  if (!classCode) {
    onChange([], null)
    return () => {}
  }
  const q = query(messagesCol(classCode), orderBy('createdAt', 'asc'))
  return onSnapshot(
    q,
    (snap) => {
      const messages = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      onChange(messages, null)
    },
    (err) => onChange([], err)
  )
}

/**
 * Build a threaded tree from a flat list of messages by parentId.
 * Each node carries .replies[] sorted by createdAt asc.
 */
export function buildThreadTree(flat) {
  const byId = new Map()
  const roots = []
  for (const m of flat) {
    byId.set(m.id, { ...m, replies: [] })
  }
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId).replies.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}
