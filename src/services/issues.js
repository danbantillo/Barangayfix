import { supabase } from '../lib/supabase'

export function fetchIssueDetails(issueId) {
  return supabase.from('issues').select('*').eq('id', issueId).maybeSingle()
}

export function fetchIssueUpdates(issueId) {
  return supabase
    .from('issue_updates')
    .select('*')
    .eq('issue_id', issueId)
    .order('created_at', { ascending: true })
}

export function fetchAllIssues() {
  return supabase
    .from('issues')
    .select('*')
    .order('created_at', { ascending: false })
}

export function fetchRecentIssues(limit) {
  return supabase
    .from('issues')
    .select('id, title, category, status, location, created_at')
    .order('created_at', { ascending: false })
    .limit(limit)
}

export function countIssues(status) {
  let query = supabase
    .from('issues')
    .select('id', { count: 'exact', head: true })
  if (status) query = query.eq('status', status)
  return query
}

export function fetchAssignedIssues(userId) {
  return supabase
    .from('issues')
    .select('*')
    .eq('assigned_to', userId)
    .order('created_at', { ascending: false })
}

export async function updateIssueStatus(issueId, status, comment, photoPath) {
  if (arguments.length < 3) {
    return supabase
      .from('issues')
      .update({ status })
      .eq('id', issueId)
  }

  const result = await supabase.rpc('update_issue_status', {
    p_issue_id: issueId,
    p_status: status,
    p_comment: comment,
    p_photo_path: photoPath,
  })
  if (result.error) throw result.error
  return result
}

export function createIssueUpdate(update) {
  return supabase
    .from('issue_updates')
    .insert(update)
    .select()
    .single()
}

export function createIssue(issue) {
  return supabase
    .from('issues')
    .insert(issue)
}

export function fetchMyIssues(userId) {
  return supabase
    .from('issues')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
}

export function deleteMyIssue(issueId, userId) {
  return supabase
    .from('issues')
    .delete()
    .eq('id', issueId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()
}

export async function updateMyIssue(issueId, userId, details) {
  const { data, error } = await supabase
    .from('issues')
    .update({
      title: details.title,
      description: details.description,
      category: details.category,
      location: details.location,
    })
    .eq('id', issueId)
    .eq('user_id', userId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  return data
}

export function deleteMyIssueComment(updateId, userId) {
  return supabase
    .from('issue_updates')
    .delete()
    .eq('id', updateId)
    .eq('user_id', userId)
    .is('status_change', null)
    .select('id')
    .maybeSingle()
}

export function updateMyIssueComment(updateId, userId, caption) {
  return supabase
    .from('issue_updates')
    .update({ caption })
    .eq('id', updateId)
    .eq('user_id', userId)
    .is('status_change', null)
    .select('id')
    .maybeSingle()
}
