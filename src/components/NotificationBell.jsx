import { useCallback, useEffect, useRef, useState } from 'react'
import {
  deleteMyNotification,
  fetchNotifications as fetchUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notifications'

function BellIcon({ className }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </svg>
  )
}

// NotificationBell.jsx
// Notification bell for topbar. Polls while visible and lets users read/clear alerts.

export default function NotificationBell({ user, onSelectIssue }) {
  const [notifications, setNotifications] = useState([])
  const [isOpen, setIsOpen]               = useState(false)
  const [toast, setToast]                 = useState(null)
  const [errorMessage, setErrorMessage]   = useState('')
  const [deletingNotificationId, setDeletingNotificationId] = useState(null)
  const bellRef                           = useRef(null)
  const initialLoadedRef                  = useRef(false)
  const knownIdsRef                       = useRef(new Set())
  const lastFetchErrorRef                 = useRef(null)
  const userId = user?.id

  const handleIncomingNotification = useCallback((newNotif) => {
    if (knownIdsRef.current.has(newNotif.id)) return
    knownIdsRef.current.add(newNotif.id)

    setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)])

    // Show live floating toast pop-up
    setToast(newNotif)
    setTimeout(() => {
      setToast((cur) => (cur?.id === newNotif.id ? null : cur))
    }, 5500)
  }, [])

  const fetchNotifications = useCallback(async () => {
    if (!userId) return
    try {
      const { data, error } = await fetchUserNotifications(userId)

      if (error) throw error

      lastFetchErrorRef.current = null
      if (!data) return

      setErrorMessage('')
      if (!initialLoadedRef.current) {
        data.forEach((n) => knownIdsRef.current.add(n.id))
        initialLoadedRef.current = true
      } else {
        const newlyArrived = data.find((n) => !n.read && !knownIdsRef.current.has(n.id))
        if (newlyArrived) handleIncomingNotification(newlyArrived)
        data.forEach((n) => knownIdsRef.current.add(n.id))
      }

      setNotifications(data)
    } catch (error) {
      const errorKey = error?.message ?? String(error)
      if (lastFetchErrorRef.current !== errorKey) {
        console.error('Could not load notifications:', error)
        lastFetchErrorRef.current = errorKey
      }
      setErrorMessage('Could not load notifications. Please try again.')
    }
  }, [handleIncomingNotification, userId])

  const markAsRead = useCallback(async (id) => {
    try {
      const { error } = await markNotificationRead(id)
      if (error) throw error
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      )
      setErrorMessage('')
    } catch (error) {
      console.error('Could not mark notification as read:', error)
      setErrorMessage('Could not update notification status.')
    }
  }, [])

  const markAllAsRead = useCallback(async () => {
    try {
      const { error } = await markAllNotificationsRead(userId)
      if (error) throw error
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
      setErrorMessage('')
    } catch (error) {
      console.error('Could not mark all notifications as read:', error)
      setErrorMessage('Could not update notification status.')
    }
  }, [userId])

  async function deleteNotification(notificationId) {
    setDeletingNotificationId(notificationId)
    setErrorMessage('')
    try {
      const { data, error } = await deleteMyNotification(notificationId, userId)
      if (error) throw error
      if (!data) {
        setErrorMessage('This notification was not deleted. It may already have been removed.')
        return
      }

      setNotifications((prev) => prev.filter((notification) => notification.id !== notificationId))
      knownIdsRef.current.delete(notificationId)
      setToast((current) => current?.id === notificationId ? null : current)
    } catch (error) {
      console.error('Could not delete notification:', error)
      setErrorMessage('Could not delete this notification. Please try again.')
    } finally {
      setDeletingNotificationId(null)
    }
  }

  useEffect(() => {
    if (!userId) return undefined

    function refreshIfVisible() {
      if (document.visibilityState === 'visible') fetchNotifications()
    }

    refreshIfVisible()
    const interval = setInterval(refreshIfVisible, 30_000)

    function handleClickOutside(e) {
      if (bellRef.current && !bellRef.current.contains(e.target)) setIsOpen(false)
    }
    document.addEventListener('visibilitychange', refreshIfVisible)
    document.addEventListener('pointerdown', handleClickOutside)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshIfVisible)
      document.removeEventListener('pointerdown', handleClickOutside)
    }
  }, [fetchNotifications, userId])

  const unreadCount = notifications.filter((n) => !n.read).length

  return (
    <div className="notif-wrapper" ref={bellRef}>
      <button
        type="button"
        className="notif-bell-btn"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={isOpen}
        title="View Notifications"
      >
        <BellIcon className="notif-icon" />
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
        )}
      </button>

      {isOpen && (
        <div className="notif-dropdown" id="notification-dropdown" role="region" aria-label="Notifications">
          <div className="notif-header">
            <div className="notif-header-title">
              <strong id="notifications-heading">Notifications</strong>
              {unreadCount > 0 && (
                <span className="notif-header-count">{unreadCount} new</span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="notif-mark-all"
                onClick={markAllAsRead}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-list">
            {errorMessage && (
              <p className="alert-error" role="alert">{errorMessage}</p>
            )}
            {notifications.length === 0 ? (
              <div className="notif-empty">
                <span>📭</span>
                <p>No notifications right now.</p>
                <small>Updates on your reports and assignments will appear here.</small>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`notif-item ${!n.read ? 'notif-unread' : ''}`}
                  onClick={() => {
                    markAsRead(n.id)
                    if (n.issue_id && onSelectIssue) {
                      onSelectIssue(n.issue_id)
                      setIsOpen(false)
                    }
                  }}
                >
                  <div className="notif-item-header">
                    <strong className="notif-item-title">{n.title}</strong>
                    <span className="notif-item-time">
                      {new Date(n.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="notif-item-msg">{n.message}</p>
                  <button
                    type="button"
                    className="button button-outline"
                    style={{ padding: '2px 6px', fontSize: 12 }}
                    disabled={deletingNotificationId === n.id}
                    onClick={(event) => {
                      event.stopPropagation()
                      deleteNotification(n.id)
                    }}
                  >
                    {deletingNotificationId === n.id ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Live Floating Toast Popup */}
      {toast && (
        <div
          className="notif-toast"
          onClick={() => {
            markAsRead(toast.id)
            if (toast.issue_id && onSelectIssue) {
              onSelectIssue(toast.issue_id)
            }
            setToast(null)
          }}
        >
          <div className="notif-toast-icon">
            <BellIcon />
          </div>
          <div className="notif-toast-content">
            <strong className="notif-toast-title">{toast.title}</strong>
            <p className="notif-toast-msg">{toast.message}</p>
          </div>
          <button
            type="button"
            className="notif-toast-close"
            onClick={(e) => {
              e.stopPropagation()
              setToast(null)
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
