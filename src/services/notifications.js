import { supabase } from '../lib/supabase'

export function createIssueNotification(notification) {
  return supabase.rpc('create_issue_notification', {
    target_user_id: notification.user_id,
    notification_title: notification.title,
    notification_message: notification.message,
    target_issue_id: notification.issue_id,
  })
}

export function fetchNotifications(userId) {
  return supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20)
}

export function markNotificationRead(notificationId) {
  return supabase
    .from('notifications')
    .update({ read: true })
    .eq('id', notificationId)
}

export function markAllNotificationsRead(userId) {
  return supabase
    .from('notifications')
    .update({ read: true })
    .eq('user_id', userId)
}

export function deleteMyNotification(notificationId, userId) {
  return supabase
    .from('notifications')
    .delete()
    .eq('id', notificationId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
}
