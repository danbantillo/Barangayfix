export const routes = {
  login: '/login',
  register: '/register',
  pendingApproval: '/pending-approval',
  integrationTest: '/integration-test',
  resident: {
    dashboard: '/resident/dashboard',
    report: '/resident/report',
    myReports: '/resident/my-reports',
    community: '/resident/community',
    profile: '/resident/profile',
  },
  admin: {
    dashboard: '/admin/dashboard',
    verify: '/admin/applications',
    users: '/admin/users',
    assign: '/admin/reports',
    officerTasks: '/admin/field-inspections',
    profile: '/admin/profile',
  },
}

export function normalizePathname(pathname) {
  const collapsed = pathname.replace(/\/{2,}/g, '/')
  const withoutTrailingSlash = collapsed.length > 1
    ? collapsed.replace(/\/+$/, '')
    : collapsed

  return withoutTrailingSlash || '/'
}
