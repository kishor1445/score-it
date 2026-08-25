export default function AdminDashboardPage() {
  return (
    <div className="p-gutter lg:p-spacing-margin-page flex-1 overflow-y-auto space-y-6">
      <div className="flex justify-between items-end mb-6">
        <div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">Platform Overview</h2>
          <p className="text-body-md font-body-md text-on-surface-variant mt-1">Real-time metrics and system health monitoring.</p>
        </div>
        <div className="text-label-sm font-label-sm text-on-surface-variant flex items-center gap-1">
          <span className="material-symbols-outlined text-sm">sync</span> Last updated: Just now
        </div>
      </div>
      
      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-surface p-5 rounded-xl border border-subtle flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-tertiary-fixed rounded-lg text-on-tertiary-fixed-variant">
              <span className="material-symbols-outlined">account_balance</span>
            </div>
            <span className="text-label-sm font-label-sm text-success bg-success/10 px-2 py-1 rounded-full flex items-center gap-1">
              <span className="material-symbols-outlined text-[10px]">arrow_upward</span> +3%
            </span>
          </div>
          <div>
            <p className="text-label-md font-label-md text-on-surface-variant uppercase tracking-wide">Total Universities</p>
            <h3 className="text-headline-lg font-headline-lg text-on-surface mt-1">42</h3>
            <div className="flex gap-4 mt-2 text-body-sm font-body-sm">
              <span className="flex items-center gap-1 text-success"><span className="w-2 h-2 rounded-full bg-success"></span>38 Active</span>
              <span className="flex items-center gap-1 text-error"><span className="w-2 h-2 rounded-full bg-error"></span>4 Suspended</span>
            </div>
          </div>
        </div>
        
        {/* Card 2 */}
        <div className="bg-surface p-5 rounded-xl border border-subtle flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-secondary-fixed rounded-lg text-on-secondary-fixed-variant">
              <span className="material-symbols-outlined">group</span>
            </div>
          </div>
          <div>
            <p className="text-label-md font-label-md text-on-surface-variant uppercase tracking-wide">Total Users</p>
            <h3 className="text-headline-lg font-headline-lg text-on-surface mt-1">46.2k</h3>
            <div className="flex gap-4 mt-2 text-body-sm font-body-sm text-on-surface-variant">
              <span>1,250 Staff</span>
              <span className="text-outline">|</span>
              <span>45,000 Students</span>
            </div>
          </div>
        </div>
        
        {/* Card 3 */}
        <div className="bg-surface p-5 rounded-xl border border-subtle flex flex-col justify-between">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-primary-fixed rounded-lg text-on-primary-fixed-variant">
              <span className="material-symbols-outlined">assignment</span>
            </div>
            <span className="text-label-sm font-label-sm text-success bg-success/10 px-2 py-1 rounded-full flex items-center gap-1">
              <span className="material-symbols-outlined text-[10px]">arrow_upward</span> +12%
            </span>
          </div>
          <div>
            <p className="text-label-md font-label-md text-on-surface-variant uppercase tracking-wide">Exams This Month</p>
            <h3 className="text-headline-lg font-headline-lg text-on-surface mt-1">842</h3>
            <p className="text-body-sm font-body-sm text-on-surface-variant mt-2">Across 28 institutions</p>
          </div>
        </div>
        
        {/* Card 4: System Health */}
        <div className="bg-surface p-5 rounded-xl border border-subtle flex flex-col justify-between bg-gradient-to-br from-surface to-surface-container-low">
          <div className="flex justify-between items-start mb-4">
            <div className="p-2 bg-surface-variant rounded-lg text-on-surface">
              <span className="material-symbols-outlined">monitor_heart</span>
            </div>
            <span className="text-label-sm font-label-sm text-success flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse"></span> Optimal
            </span>
          </div>
          <div>
            <p className="text-label-md font-label-md text-on-surface-variant uppercase tracking-wide">System Health</p>
            <div className="space-y-2 mt-3">
              <div className="flex justify-between items-center text-body-sm font-body-sm">
                <span className="text-on-surface-variant">AI Proctor Model</span>
                <span className="text-success font-medium">99.9% Uptime</span>
              </div>
              <div className="flex justify-between items-center text-body-sm font-body-sm">
                <span className="text-on-surface-variant">Server Load</span>
                <span className="text-on-surface font-medium">34%</span>
              </div>
              <div className="w-full bg-surface-variant rounded-full h-1.5 mt-1">
                <div className="bg-primary h-1.5 rounded-full" style={{ width: '34%' }}></div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Recent Activity & Detailed Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
        {/* Recent Signups */}
        <div className="lg:col-span-2 bg-surface rounded-xl border border-subtle overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-subtle bg-surface-muted flex justify-between items-center">
            <h3 className="text-headline-sm font-headline-sm text-on-surface">Recent Institution Signups</h3>
            <button className="text-label-sm font-label-sm text-primary hover:underline">View All</button>
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-muted text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider">
                  <th className="px-5 py-3 font-medium">Institution Name</th>
                  <th className="px-5 py-3 font-medium">Region</th>
                  <th className="px-5 py-3 font-medium">Plan</th>
                  <th className="px-5 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="text-body-sm font-body-sm divide-y divide-subtle">
                <tr className="hover:bg-surface-container-lowest transition-colors h-table-row-height">
                  <td className="px-5 py-2 font-medium text-on-surface">Global Tech Institute</td>
                  <td className="px-5 py-2 text-on-surface-variant">North America</td>
                  <td className="px-5 py-2 text-on-surface-variant">Enterprise</td>
                  <td className="px-5 py-2 text-right">
                    <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-tertiary-fixed text-on-tertiary-fixed-variant rounded">Onboarding</span>
                  </td>
                </tr>
                <tr className="hover:bg-surface-container-lowest transition-colors h-table-row-height">
                  <td className="px-5 py-2 font-medium text-on-surface">Nexus University</td>
                  <td className="px-5 py-2 text-on-surface-variant">Europe</td>
                  <td className="px-5 py-2 text-on-surface-variant">Standard</td>
                  <td className="px-5 py-2 text-right">
                    <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-success/10 text-success rounded">Active</span>
                  </td>
                </tr>
                <tr className="hover:bg-surface-container-lowest transition-colors h-table-row-height">
                  <td className="px-5 py-2 font-medium text-on-surface">Apex Academy of Sciences</td>
                  <td className="px-5 py-2 text-on-surface-variant">Asia Pacific</td>
                  <td className="px-5 py-2 text-on-surface-variant">Enterprise</td>
                  <td className="px-5 py-2 text-right">
                    <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-success/10 text-success rounded">Active</span>
                  </td>
                </tr>
                <tr className="hover:bg-surface-container-lowest transition-colors h-table-row-height">
                  <td className="px-5 py-2 font-medium text-on-surface">Meridian College</td>
                  <td className="px-5 py-2 text-on-surface-variant">North America</td>
                  <td className="px-5 py-2 text-on-surface-variant">Standard</td>
                  <td className="px-5 py-2 text-right">
                    <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-tertiary-fixed text-on-tertiary-fixed-variant rounded">Onboarding</span>
                  </td>
                </tr>
                <tr className="hover:bg-surface-container-lowest transition-colors h-table-row-height">
                  <td className="px-5 py-2 font-medium text-on-surface">Oasis Online Learning</td>
                  <td className="px-5 py-2 text-on-surface-variant">Middle East</td>
                  <td className="px-5 py-2 text-on-surface-variant">Basic</td>
                  <td className="px-5 py-2 text-right">
                    <span className="inline-block px-2 py-1 text-[10px] font-bold uppercase tracking-wider bg-error-container text-on-error-container rounded">Suspended</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        
        {/* Quick Actions & Alerts */}
        <div className="space-y-6">
          <div className="bg-surface rounded-xl border border-subtle p-5">
            <h3 className="text-headline-sm font-headline-sm text-on-surface mb-4">Active Alerts</h3>
            <div className="space-y-3">
              <div className="p-3 border border-warning/30 bg-warning/5 rounded-lg flex gap-3 items-start">
                <span className="material-symbols-outlined text-warning text-lg">warning</span>
                <div>
                  <h4 className="text-label-md font-label-md text-on-surface font-semibold">High Capacity Warning</h4>
                  <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">Concurrent exams nearing 80% of current server capacity allocation.</p>
                </div>
              </div>
              <div className="p-3 border border-subtle rounded-lg flex gap-3 items-start">
                <span className="material-symbols-outlined text-secondary text-lg">info</span>
                <div>
                  <h4 className="text-label-md font-label-md text-on-surface font-semibold">Model Update Scheduled</h4>
                  <p className="text-body-sm font-body-sm text-on-surface-variant mt-1">v4.2 vision model deployment at 02:00 UTC tomorrow.</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="bg-surface rounded-xl border border-subtle p-5">
            <h3 className="text-headline-sm font-headline-sm text-on-surface mb-4">Quick Actions</h3>
            <div className="grid grid-cols-2 gap-3">
              <button className="flex flex-col items-center justify-center p-4 border border-subtle rounded-lg hover:bg-surface-container-lowest hover:border-primary transition-all text-on-surface-variant hover:text-primary">
                <span className="material-symbols-outlined mb-2">domain_add</span>
                <span className="text-label-md font-label-md">New Univ.</span>
              </button>
              <button className="flex flex-col items-center justify-center p-4 border border-subtle rounded-lg hover:bg-surface-container-lowest hover:border-primary transition-all text-on-surface-variant hover:text-primary">
                <span className="material-symbols-outlined mb-2">assessment</span>
                <span className="text-label-md font-label-md">Global Report</span>
              </button>
              <button className="flex flex-col items-center justify-center p-4 border border-subtle rounded-lg hover:bg-surface-container-lowest hover:border-primary transition-all text-on-surface-variant hover:text-primary">
                <span className="material-symbols-outlined mb-2">manage_accounts</span>
                <span className="text-label-md font-label-md">Admin Roles</span>
              </button>
              <button className="flex flex-col items-center justify-center p-4 border border-subtle rounded-lg hover:bg-surface-container-lowest hover:border-primary transition-all text-on-surface-variant hover:text-primary">
                <span className="material-symbols-outlined mb-2">bug_report</span>
                <span className="text-label-md font-label-md">System Logs</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
