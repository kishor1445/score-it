import React from 'react';
import Link from 'next/link';
import Image from 'next/image';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-background text-on-background font-sans">
      {/* SideNavBar */}
      <nav className="fixed left-0 top-0 h-full w-[280px] bg-surface-container-low border-r border-subtle flex-col py-spacing-margin-page hidden lg:flex z-20">
        <div className="px-gutter mb-8 flex items-center gap-3">
          <span className="material-symbols-outlined text-primary text-3xl">school</span>
          <div>
            <h1 className="text-headline-md font-headline-md font-bold text-primary">Score It</h1>
            <p className="text-label-sm font-label-sm text-on-surface-variant uppercase tracking-wider">Academic Admin</p>
          </div>
        </div>
        <div className="flex-1 px-gutter space-y-1">
          <Link href="/admin" className="flex items-center gap-3 px-3 py-2 text-primary font-bold border-r-4 border-primary bg-surface-container-high rounded-l">
            <span className="material-symbols-outlined">dashboard</span>
            <span className="text-label-md font-label-md">Dashboard</span>
          </Link>
          <Link href="/admin/universities" className="flex items-center gap-3 px-3 py-2 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors duration-200 rounded-l">
            <span className="material-symbols-outlined">domain</span>
            <span className="text-label-md font-label-md">Universities</span>
          </Link>
          <Link href="/admin/logs" className="flex items-center gap-3 px-3 py-2 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors duration-200 rounded-l">
            <span className="material-symbols-outlined">history_edu</span>
            <span className="text-label-md font-label-md">Audit Logs</span>
          </Link>
          <Link href="/admin/settings" className="flex items-center gap-3 px-3 py-2 text-on-surface-variant hover:text-primary hover:bg-surface-container-high transition-colors duration-200 rounded-l">
            <span className="material-symbols-outlined">settings</span>
            <span className="text-label-md font-label-md">Settings</span>
          </Link>
        </div>
        <div className="px-gutter mt-auto pt-8 border-t border-subtle space-y-4">
          <button className="w-full text-center py-2 px-4 bg-surface-container-highest text-on-surface text-label-md font-label-md rounded border border-subtle hover:bg-surface-container-high transition-colors">
            Support Portal
          </button>
          <div className="flex items-center gap-3 px-3 py-2 text-on-surface-variant hover:text-error cursor-pointer rounded transition-colors duration-200">
            <img 
              className="w-8 h-8 rounded-full object-cover" 
              alt="Admin User Avatar" 
              src="https://lh3.googleusercontent.com/aida-public/AB6AXuCBg8jMkHpKrYnjeSJbVEDc5gzOLgtIk0npQDpB6T5xnz_P7GMltdcCTmhSP6W9wb53oaIWdVaJo4gdA9_bfgNXsFnlq-oDs5S37Iop-Jd2Z045VqxzfgBs0eAmhE3KRu08jnlI8va_py1i_R6fqktq2mlnVANtoMJGP5wCXmY9_Enx8lqN7zPzaoEKKn2UT_5oDvjOTnfYpmt4nb9vGSNEcc0BnpZzUcoHsjC5Y3pkVxCFs6NI_BfVlQ"
            />
            <span className="material-symbols-outlined ml-auto">logout</span>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 lg:ml-[280px] w-full lg:w-[calc(100%-280px)] flex flex-col min-h-screen">
        {/* TopNavBar */}
        <header className="flex justify-between items-center w-full px-spacing-margin-page lg:px-gutter h-[64px] bg-surface border-b border-subtle sticky top-0 z-10">
          <div className="flex items-center lg:hidden gap-4">
            <span className="material-symbols-outlined text-primary text-2xl">school</span>
            <h1 className="text-headline-sm font-headline-sm font-black text-on-surface">Score It</h1>
          </div>
          <div className="hidden lg:flex items-center flex-1 max-w-md">
            <div className="relative w-full">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-lg">search</span>
              <input 
                className="w-full pl-10 pr-4 py-2 bg-surface-muted border border-subtle rounded text-body-sm font-body-sm text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all" 
                placeholder="Search institutions, users..." 
                type="text"
              />
            </div>
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <button className="hidden md:block bg-primary text-on-primary px-4 py-2 rounded text-label-md font-label-md font-bold hover:bg-primary-container transition-colors">
              Add University
            </button>
            <div className="flex gap-2 text-on-surface-variant">
              <button className="p-2 hover:bg-surface-container-lowest rounded-full transition-all hover:text-on-surface">
                <span className="material-symbols-outlined">notifications</span>
              </button>
              <button className="p-2 hover:bg-surface-container-lowest rounded-full transition-all hover:text-on-surface">
                <span className="material-symbols-outlined">help_outline</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        {children}
      </main>
    </div>
  );
}
