import React, { useState, useEffect, useCallback } from 'react';
import * as dataService from '../services/dataService';
import { TtsGeneration } from '../types';
import { DownloadIcon, SoundWaveIcon, HistoryIcon } from './icons';
import { LoadingIndicator } from './LoadingIndicator';

type GenerationStatus = 'idle' | 'generating' | 'success' | 'error';
type ActiveTab = 'generator' | 'history';
type TtsProvider = 'gemini' | 'huggingface' | 'index-tts2';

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

// HuggingFace TTS voices (lightweight options)
const HUGGINGFACE_VOICES = [
    { name: 'Default', id: 'default' },
    { name: 'Male 1', id: 'male_1' },
    { name: 'Female 1', id: 'female_1' },
    { name: 'Neutral', id: 'neutral' },
];

// IndexTTS2 voices
const INDEXTTS2_VOICES = [
    { name: 'Default', id: 'default' },
    { name: 'Voice 1', id: 'voice_1' },
    { name: 'Voice 2', id: 'voice_2' },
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
    
    const [selectedProvider, setSelectedProvider] = useState<TtsProvider>('gemini');
    const [selectedVoice, setSelectedVoice] = useState<string>(GEMINI_VOICES_WITH_ALIASES[0].id);
    const [voiceSampleUrl, setVoiceSampleUrl] = useState<string>('');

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
            let audioBlob: Blob;
            
            // Use the appropriate TTS service based on provider
            switch (selectedProvider) {
                case 'huggingface':
                    audioBlob = await dataService.generateHuggingFaceTts(inputText, selectedVoice);
                    break;
                case 'index-tts2':
                    audioBlob = await dataService.generateIndexTts2(inputText, selectedVoice);
                    break;
                case 'gemini':
                default:
                    audioBlob = await dataService.generateTtsWithGemini(inputText, selectedVoice);
                    break;
            }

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
            // Safely extract error message, providing a fallback
            const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
            setError(errorMessage);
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
        <div className="flex h-full flex-col gap-6">
            <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Enter text here..."
                className="w-full flex-grow min-h-[200px] resize-y bg-eburon-panel border border-eburon-border rounded-xl p-4 focus:outline-none focus:ring-2 focus:ring-eburon-accent text-lg font-mono"
                disabled={status === 'generating'}
            />

            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                    <button 
                        onClick={handleGenerate} 
                        disabled={status === 'generating'}
                        className="bg-eburon-accent hover:bg-eburon-accent-dark text-white font-bold py-3 px-6 rounded-lg transition-colors flex items-center justify-center disabled:bg-gray-600 disabled:cursor-not-allowed w-full lg:w-auto"
                    >
                        {status === 'generating' && (
                            <div className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin mr-3"></div>
                        )}
                        {getStatusMessage()}
                    </button>
                    
                    <div className="relative w-full lg:w-56">
                        <select
                            id="provider-select"
                            aria-label="TTS Provider"
                            value={selectedProvider}
                            onChange={(e) => {
                                setSelectedProvider(e.target.value as TtsProvider);
                                // Reset voice when provider changes
                                setSelectedVoice(
                                    e.target.value === 'gemini' ? GEMINI_VOICES_WITH_ALIASES[0].id :
                                    e.target.value === 'huggingface' ? HUGGINGFACE_VOICES[0].id :
                                    INDEXTTS2_VOICES[0].id
                                );
                            }}
                            className="w-full bg-eburon-panel border border-eburon-border rounded-lg py-3 pl-3 pr-8 appearance-none focus:outline-none focus:ring-2 focus:ring-eburon-accent"
                        >
                            <option value="gemini">Gemini TTS</option>
                            <option value="huggingface">HuggingFace (Sesame)</option>
                            <option value="index-tts2">IndexTTS2</option>
                        </select>
                    </div>

                    <div className="relative w-full lg:w-56">
                        <select
                            id="voice-select"
                            aria-label="Voice"
                            value={selectedVoice}
                            onChange={(e) => setSelectedVoice(e.target.value)}
                            className="w-full bg-eburon-panel border border-eburon-border rounded-lg py-3 pl-3 pr-8 appearance-none focus:outline-none focus:ring-2 focus:ring-eburon-accent disabled:opacity-50"
                            disabled={status === 'generating'}
                        >
                            {selectedProvider === 'gemini' && GEMINI_VOICES_WITH_ALIASES.map(voice => (
                                <option key={voice.id} value={voice.id}>{voice.name}</option>
                            ))}
                            {selectedProvider === 'huggingface' && HUGGINGFACE_VOICES.map(voice => (
                                <option key={voice.id} value={voice.id}>{voice.name}</option>
                            ))}
                            {selectedProvider === 'index-tts2' && INDEXTTS2_VOICES.map(voice => (
                                <option key={voice.id} value={voice.id}>{voice.name}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {selectedProvider === 'huggingface' && (
                    <div className="flex flex-col gap-2 rounded-lg border border-eburon-border bg-eburon-bg/50 p-4 text-sm text-eburon-fg/80 sm:flex-row sm:items-center">
                        <label className="font-semibold">Voice Sample (for cloning):</label>
                        <input
                            type="file"
                            accept="audio/*"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                    const url = URL.createObjectURL(file);
                                    setVoiceSampleUrl(url);
                                }
                            }}
                            className="text-sm"
                        />
                    </div>
                )}

                {error && <p className="text-red-400 text-sm">{error}</p>}
            </div>

            {generatedAudio && (
                <div className="bg-eburon-panel p-4 rounded-xl border border-eburon-border">
                    <h3 className="font-semibold mb-2">Generated Audio</h3>
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <audio src={generatedAudio.url} controls className="w-full sm:flex-1" />
                        <a 
                            href={generatedAudio.url} 
                            download={`eburon_tts_${Date.now()}.wav`}
                            className="flex h-12 w-full items-center justify-center rounded-lg border border-eburon-border bg-eburon-bg text-eburon-accent transition-colors hover:bg-eburon-accent/10 sm:w-12"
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
                <div className="p-6 sm:p-8 text-center text-eburon-fg/60">
                    <HistoryIcon className="w-12 h-12 mx-auto mb-4" />
                    <p>Your generated audio will appear here.</p>
                </div>
            ) : (
                <ul className="divide-y divide-eburon-border -mx-4">
                    {history.map(gen => (
                        <li key={gen.id} className="p-4">
                             <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-sm text-eburon-fg/80 italic flex-1 truncate">"{gen.input_text}"</p>
                                <audio src={gen.audio_url} controls className="w-full sm:w-80 h-10" />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
    
    return (
        <div className="h-full flex flex-col overflow-hidden p-4 sm:p-6 lg:p-8">
            <div className="space-y-2">
                <h1 className="text-3xl font-bold text-eburon-fg">TTS Studio</h1>
                <p className="text-eburon-fg/70">
                    Create studio-quality voiceovers with AI. Text is automatically enhanced for human-like delivery.
                </p>
            </div>
            
            <div className="mt-6 flex flex-wrap gap-2 border-b border-eburon-border">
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
            
            <div className="flex-grow overflow-y-auto pt-6">
                {activeTab === 'generator' && renderGenerator()}
                {activeTab === 'history' && renderHistory()}
            </div>
        </div>
    );
};

export default TTSStudioView;
