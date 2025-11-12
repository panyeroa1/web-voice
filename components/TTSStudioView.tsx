import React, { useState, useEffect, useCallback } from 'react';
import * as dataService from '../services/dataService';
import { TtsGeneration } from '../types';
import { DownloadIcon, SoundWaveIcon, HistoryIcon } from './icons';
import { LoadingIndicator } from './LoadingIndicator';

type GenerationStatus = 'idle' | 'generating' | 'success' | 'error';
type ActiveTab = 'generator' | 'history';

// All known Gemini TTS prebuilt voices with precious stone aliases.
const GEMINI_VOICES_WITH_ALIASES = [
    { name: 'Diamond', id: 'Kore' },
    { name: 'Ruby', id: 'Puck' },
    { name: 'Sapphire', id: 'Charon' },
    { name: 'Emerald', id: 'Zephyr' },
    { name: 'Pearl', id: 'Fenrir' },
    { name: 'Opal', id: 'Aoede' },
    { name: 'Amethyst', id: 'Calypso' },
    { name: 'Topaz', id: 'Hephaestus' },
    { name: 'Garnet', id: 'Hermes' },
    { name: 'Aquamarine', id: 'Hyperion' },
    { name: 'Peridot', id: 'Mnemosyne' },
    { name: 'Tourmaline', id: 'Oceanus' },
    { name: 'Zircon', id: 'Persephone' },
    { name: 'Alexandrite', id: 'Prometheus' },
    { name: 'Tanzanite', id: 'Tethys' },
    { name: 'Onyx', id: 'Theia' },
    { name: 'Jade', id: 'Uranus' },
];

const TabButton: React.FC<{
    label: string;
    icon: React.FC<React.SVGProps<SVGSVGElement>>;
    isActive: boolean;
    onClick: () => void;
}> = ({ label, icon: Icon, isActive, onClick }) => (
    <button
        onClick={onClick}
        className={`flex items-center gap-2 py-3 px-5 font-semibold transition-colors border-b-2 ${
            isActive
                ? 'text-eburon-accent border-eburon-accent'
                : 'text-eburon-fg/70 hover:text-eburon-fg border-transparent hover:border-eburon-border'
        }`}
    >
        <Icon className="w-5 h-5" />
        <span>{label}</span>
    </button>
);

const TTSStudioView: React.FC = () => {
    const [inputText, setInputText] = useState(
`Welcome to the Eburon TTS Studio! You can use SSML tags like <speak> and <prosody> for more control over the speech output.`
    );
    const [status, setStatus] = useState<GenerationStatus>('idle');
    const [error, setError] = useState<string | null>(null);
    const [generatedAudio, setGeneratedAudio] = useState<{ url: string, blob: Blob } | null>(null);
    const [history, setHistory] = useState<TtsGeneration[]>([]);
    const [isLoadingHistory, setIsLoadingHistory] = useState(true);
    
    const [selectedVoice, setSelectedVoice] = useState<string>(GEMINI_VOICES_WITH_ALIASES[0].id);

    const [activeTab, setActiveTab] = useState<ActiveTab>('generator');

    useEffect(() => {
        // History is now session-only to avoid using expired blob URLs from IndexedDB.
        // It will be empty on each page load.
        setIsLoadingHistory(false);
    }, []);

    const handleGenerate = async () => {
        if (!inputText.trim() || !selectedVoice) {
            setError("Please enter text and select a voice.");
            return;
        }
        
        setStatus('generating');
        setError(null);
        setGeneratedAudio(null);
        
        try {
            const audioBlob = await dataService.generateTtsWithGemini(inputText, selectedVoice);

            // Create a local blob URL instead of uploading.
            const localUrl = URL.createObjectURL(audioBlob);

            // Create a history item just for the current session's state.
            const newGeneration: TtsGeneration = {
                id: `local-${Date.now()}`,
                created_at: new Date().toISOString(),
                input_text: inputText,
                audio_url: localUrl,
            };

            setGeneratedAudio({ url: localUrl, blob: audioBlob });
            setHistory(prev => [newGeneration, ...prev]);
            setStatus('success');

        } catch (err: any) {
            console.error("TTS Generation failed:", err);
            setError(err.message);
            setStatus('error');
        }
    };

    const getStatusMessage = () => {
        switch (status) {
            case 'generating': return 'Generating...';
            default: return 'Generate Audio';
        }
    };

    const renderGenerator = () => (
        <div className="flex flex-col gap-6 h-full">
            <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Enter text here..."
                className="w-full flex-grow bg-eburon-panel border border-eburon-border rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-eburon-accent text-lg font-mono"
                disabled={status === 'generating'}
            />

            <div className="flex items-center gap-4">
                <button 
                    onClick={handleGenerate} 
                    disabled={status === 'generating'}
                    className="bg-eburon-accent hover:bg-eburon-accent-dark text-white font-bold py-3 px-6 rounded-lg transition-colors flex items-center justify-center disabled:bg-gray-600 disabled:cursor-not-allowed"
                >
                    {status === 'generating' && (
                        <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin mr-3"></div>
                    )}
                    {getStatusMessage()}
                </button>
                    <div className="relative">
                    <select
                        id="voice-select"
                        aria-label="Voice"
                        value={selectedVoice}
                        onChange={(e) => setSelectedVoice(e.target.value)}
                        className="bg-eburon-panel border border-eburon-border rounded-lg py-3 pl-3 pr-8 appearance-none focus:outline-none focus:ring-2 focus:ring-eburon-accent disabled:opacity-50"
                        disabled={status === 'generating'}
                    >
                        {GEMINI_VOICES_WITH_ALIASES.map(voice => (
                            <option key={voice.id} value={voice.id}>{voice.name}</option>
                        ))}
                    </select>
                </div>
                {error && <p className="text-red-400 text-sm self-end">{error}</p>}
            </div>

            {generatedAudio && (
                <div className="bg-eburon-panel p-4 rounded-xl border border-eburon-border">
                    <h3 className="font-semibold mb-2">Generated Audio</h3>
                    <div className="flex items-center gap-4">
                        <audio src={generatedAudio.url} controls className="w-full" />
                        <a 
                            href={generatedAudio.url} 
                            download={`eburon_tts_${Date.now()}.wav`}
                            className="p-3 bg-eburon-bg hover:bg-eburon-accent/20 text-eburon-accent rounded-lg"
                            title="Download WAV"
                        >
                            <DownloadIcon className="w-6 h-6" />
                        </a>
                    </div>
                </div>
            )}
        </div>
    );

    const renderHistory = () => (
        <>
            {isLoadingHistory ? (
                <LoadingIndicator text="Loading History" size="small" />
            ) : history.length === 0 ? (
                <div className="p-8 text-center text-eburon-fg/60">
                    <HistoryIcon className="w-12 h-12 mx-auto mb-4" />
                    <p>Your generated audio will appear here.</p>
                </div>
            ) : (
                <ul className="divide-y divide-eburon-border -mx-4">
                    {history.map(gen => (
                        <li key={gen.id} className="p-4">
                             <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                <p className="text-sm text-eburon-fg/80 italic flex-1">"{gen.input_text}"</p>
                                <audio src={gen.audio_url} controls className="sm:w-80 w-full h-10" />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
    
    return (
        <div className="p-8 h-full flex flex-col">
            <div>
                <h1 className="text-3xl font-bold text-eburon-fg mb-2">TTS Studio</h1>
                <p className="text-eburon-fg/70 mb-6">
                    Create studio-quality voiceovers with AI. Text is automatically enhanced for human-like delivery.
                </p>
            </div>
            
            <div className="flex border-b border-eburon-border">
                <TabButton
                    label="Generator"
                    icon={SoundWaveIcon}
                    isActive={activeTab === 'generator'}
                    onClick={() => setActiveTab('generator')}
                />
                <TabButton
                    label="History"
                    icon={HistoryIcon}
                    isActive={activeTab === 'history'}
                    onClick={() => setActiveTab('history')}
                />
            </div>
            
            <div className="flex-grow pt-6 overflow-y-auto">
                {activeTab === 'generator' && renderGenerator()}
                {activeTab === 'history' && renderHistory()}
            </div>
        </div>
    );
};

export default TTSStudioView;