import React from 'react';
import { Loader2 } from 'lucide-react';
import { AdminAnalyticsView } from './components/admin/AdminAnalyticsView';
import { AllDocumentsView } from './components/admin/AllDocumentsView';
import { AuditTrailView } from './components/admin/AuditTrailView';
import { DuplicateRulesView } from './components/admin/DuplicateRulesView';
import { FoldersTypesView } from './components/admin/FoldersTypesView';
import { NotificationRulesView } from './components/admin/NotificationRulesView';
import { OfficesPathsView } from './components/admin/OfficesPathsView';
import { UsersRolesView } from './components/admin/UsersRolesView';
import { ApproverDashboard } from './components/approver/ApproverDashboard';
import { ReviewInboxView } from './components/approver/ReviewInboxView';
import { WorkspaceAccessPage } from './components/auth/WorkspaceAccessPage';
import { ChmsuSeal } from './components/common/StatusBadge';
import { AppShell } from './components/layout/AppShell';
import { RegularDashboard } from './components/regular/RegularDashboard';
import { ArchiveView } from './components/shared/ArchiveView';
import { DocumentSubmissionView } from './components/shared/DocumentSubmissionView';
import { DocumentTrackingView } from './components/shared/DocumentTrackingView';
import { DocTrackProvider, useDocTrack } from './context/DocTrackContext';

const DocTrackRouter: React.FC = () => {
  const { authLoading, currentUser, activeNav } = useDocTrack();

  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7F4] p-6 text-center">
        <ChmsuSeal size="lg" />
        <div className="mt-4 flex items-center gap-2 text-sm font-bold text-chmsu-900">
          <Loader2 className="h-4 w-4 animate-spin text-chmsu-700" />
          Loading CHMSU DocTrack...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <WorkspaceAccessPage />;
  }

  const renderSection = () => {
    switch (activeNav) {
      // Regular User
      case 'regular-dashboard':
        return <RegularDashboard />;
      case 'submit-document':
        return <DocumentSubmissionView />;
      case 'track-document':
        return <DocumentTrackingView />;
      case 'document-archive':
        return <ArchiveView />;

      // Office Staff / Approver
      case 'approver-dashboard':
        return <ApproverDashboard />;
      case 'approver-inbox':
        return <ReviewInboxView initialTab="needs-review" />;
      case 'approver-archive':
        return <ReviewInboxView initialTab="finished" />;
      case 'approver-register':
        return <DocumentSubmissionView />;
      case 'approver-track':
        return <DocumentTrackingView />;

      // Administrator
      case 'admin-analytics':
        return <AdminAnalyticsView />;
      case 'admin-documents':
        return <AllDocumentsView />;
      case 'admin-folders':
        return <FoldersTypesView />;
      case 'admin-users':
        return <UsersRolesView />;
      case 'admin-offices':
        return <OfficesPathsView />;
      case 'admin-duplicate-rules':
        return <DuplicateRulesView />;
      case 'admin-notification-rules':
        return <NotificationRulesView />;
      case 'admin-audit-trail':
        return <AuditTrailView />;

      default:
        return <RegularDashboard />;
    }
  };

  return <AppShell>{renderSection()}</AppShell>;
};

export default function App() {
  return (
    <DocTrackProvider>
      <DocTrackRouter />
    </DocTrackProvider>
  );
}
