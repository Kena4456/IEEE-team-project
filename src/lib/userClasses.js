/**
 * Firestore service for a user's "My Classes" — stored at:
 *   /users/{uid}/classes/{courseId}
 *
 * Each doc carries the same shape that paperApi normalizes
 * (id, code, title, subject, number, instructors[], components[], days[],
 *  timeOfDay, meetings[], primaryLocation) plus a server-set `addedAt` stamp
 * for sort order.
 */

import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
} from 'firebase/firestore'
import { db } from '../firebase'

function classesCol(uid) {
  return collection(db, 'users', uid, 'classes')
}

/** Strip undefineds + non-serializable junk so Firestore accepts the doc. */
function sanitize(course) {
  return JSON.parse(JSON.stringify(course))
}

export async function addUserClass(uid, course) {
  if (!uid || !course?.id) throw new Error('addUserClass: uid and course.id required')
  const ref = doc(classesCol(uid), course.id)
  await setDoc(ref, { ...sanitize(course), addedAt: serverTimestamp() })
}

export async function removeUserClass(uid, courseId) {
  if (!uid || !courseId) throw new Error('removeUserClass: uid and courseId required')
  await deleteDoc(doc(classesCol(uid), courseId))
}

/**
 * Subscribe to live updates of a user's classes.
 * Returns an unsubscribe function. Calls `onChange(classes, error)` whenever
 * the snapshot resolves; `error` is set if the listener errors out.
 */
export function subscribeToUserClasses(uid, onChange) {
  if (!uid) {
    onChange([], null)
    return () => {}
  }
  const q = query(classesCol(uid), orderBy('addedAt', 'asc'))
  return onSnapshot(
    q,
    (snap) => {
      const classes = snap.docs.map((d) => ({ ...d.data(), id: d.id }))
      onChange(classes, null)
    },
    (err) => onChange([], err)
  )
}
