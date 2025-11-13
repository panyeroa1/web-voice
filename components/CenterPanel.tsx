import React, { Suspense } from 'react';
import { ActiveView } from '../types';
import { LoadingIndicator } from './LoadingIndicator';
import { MenuIcon } from './icons';
import { ThemeToggle } from './ThemeToggle';

// Lazy load the main view components
const ChatbotView = React.lazy(() => import('./ChatbotView'));
const AgentsView = React.lazy(() => import('./AgentsView'));
const CrmView = React.lazy(() => import('./CrmView'));
const VoicesView = React.lazy(() => import('./VoicesView'));
const CallLogsView = React.lazy(() => import('./CallLogsView'));
const TTSStudioView = React.lazy(() => import('./TTSStudioView'));


interface CenterPanelProps {
  activeView: ActiveView;
  setGeneratedAppHtml: (html: string | null) => void;
  onMenuClick: () => void;
}

export const CenterPanel: React.FC<CenterPanelProps> = ({ 
  activeView, 
  setGeneratedAppHtml,
  onMenuClick,
}) => {
  const viewTitles: Record<ActiveView, string> = {
    [ActiveView.Agents]: "Agents",
    [ActiveView.CRM]: "CRM",
    [ActiveView.Voices]: "Voice Library",
    [ActiveView.TTSStudio]: "TTS Studio",
    [ActiveView.Chatbot]: "AI Assistant",
    [ActiveView.CallLogs]: "Call History",
    [ActiveView.WebDemo]: "Web Demo",
  }

  const renderContent = () => {
    switch (activeView) {
      case ActiveView.Chatbot:
        return <ChatbotView setGeneratedAppHtml={setGeneratedAppHtml} />;
      case ActiveView.Agents:
        return <AgentsView />;
      case ActiveView.CRM:
        return <CrmView />;
      case ActiveView.Voices:
        return <VoicesView />;
      case ActiveView.CallLogs:
        return <CallLogsView />;
      case ActiveView.TTSStudio:
        return <TTSStudioView />;
      default:
        return <AgentsView />;
    }
  };

  return (
    <main className="flex-1 bg-eburon-bg overflow-hidden flex flex-col">
       <header className="flex lg:hidden items-center justify-between p-4 h-[73px] border-b border-eburon-border flex-shrink-0 gap-4">
          <div className="flex items-center gap-3">
            <button onClick={onMenuClick} className="p-2 rounded-lg hover:bg-white/10">
                <MenuIcon className="w-6 h-6" />
            </button>
            <h1 className="text-xl font-bold">{viewTitles[activeView]}</h1>
          </div>
          <ThemeToggle showLabel={false} className="px-2 py-1" />
      </header>
      <Suspense fallback={<LoadingIndicator text={`Loading ${activeView}...`} />}>
        <div className="flex-grow overflow-y-auto">
            <div className="hidden lg:flex justify-end px-4 sm:px-6 md:px-8 pt-4">
              <ThemeToggle className="px-3 py-1.5" />
            </div>
            <div className="p-4 sm:p-6 md:p-8">
              {renderContent()}
            </div>
        </div>
      </Suspense>
    </main>
  );
};
