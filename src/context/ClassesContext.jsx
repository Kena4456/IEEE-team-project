import { createContext, useContext, useEffect, useState } from 'react'
import { useAuth } from './AuthContext'
import {
  addUserClass,
  removeUserClass,
  subscribeToUserClasses,
} from '../lib/userClasses'

const ClassesContext = createContext()

/**
 * Holds the current user's "My Classes" list, sourced live from Firestore at
 * /users/{uid}/classes. Pushes optimistic updates locally on add/remove so the
 * sidebar feels instant; Firestore's onSnapshot reconciles a moment later.
 */
export function ClassesProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid || null

  const [classes, setClasses] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!uid) {
      setClasses([])
      setLoading(false)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    const unsub = subscribeToUserClasses(uid, (next, err) => {
      if (err) {
        setError(err)
        setLoading(false)
        return
      }
      setClasses(next)
      setLoading(false)
    })
    return unsub
  }, [uid])

  async function addClass(course) {
    if (!uid) return
    if (classes.some((c) => c.id === course.id)) return
    // Optimistic — Firestore snapshot will overwrite shortly with server data.
    setClasses((prev) =>
      prev.some((c) => c.id === course.id) ? prev : [...prev, course]
    )
    try {
      await addUserClass(uid, course)
    } catch (e) {
      setError(e)
      setClasses((prev) => prev.filter((c) => c.id !== course.id))
    }
  }

  async function removeClass(id) {
    if (!uid) return
    const prevSnapshot = classes
    setClasses((prev) => prev.filter((c) => c.id !== id))
    try {
      await removeUserClass(uid, id)
    } catch (e) {
      setError(e)
      setClasses(prevSnapshot)
    }
  }

  function hasClass(id) {
    return classes.some((c) => c.id === id)
  }

  return (
    <ClassesContext.Provider
      value={{ classes, addClass, removeClass, hasClass, loading, error }}
    >
      {children}
    </ClassesContext.Provider>
  )
}

export function useClasses() {
  const ctx = useContext(ClassesContext)
  if (!ctx) throw new Error('useClasses must be used inside <ClassesProvider>')
  return ctx
}
