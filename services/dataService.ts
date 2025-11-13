import * as idbService from './idbService';
import * as supabaseService from './supabaseService';
import * as blandAiService from './blandAiService';
import * as geminiService from './geminiService';
import { Agent, Voice, CallLog, TtsGeneration, ChatMessage, Feedback, AgentFeedback, LiveTranscript, CrmBooking } from '../types';
import { crmService } from './crmService';
import { AYLA_DEFAULT_AGENT } from '../constants';

type DbMode = 'supabase' | 'indexedDB';
let dbMode: DbMode = 'supabase'; // Assume online by default

export async function initializeDataLayer(): Promise<void> {
  try {
    // A simple, fast query to check if Supabase is reachable.
    const { error } = await supabaseService.supabase
      .from('agents')
      .select('id', { count: 'exact', head: true });

    // We only consider network-related errors as a signal to go offline.
    // Other errors (like table not found on first run) are not connection issues.
    if (error && (error.message.includes('network error') || error.message.includes('Failed to fetch'))) {
      throw new Error('Supabase network error');
    }
    
    console.log('Supabase connection successful. Using online mode.');
    dbMode = 'supabase';
  } catch (e) {
    console.warn('Supabase connection failed. Falling back to IndexedDB for this session.', (e as Error).message);
    dbMode = 'indexedDB';
  }
  
  // Initialize IndexedDB in either case, as it's our fallback.
  await idbService.initDB();
}

// --- AGENTS ---
// This function is the single source of truth for the active agent, as per design comments.
// It is managed locally as the backend schema does not support this flag.
export async function getActiveDialerAgent(): Promise<Agent | null> {
    const agents = await idbService.getAgentsFromIdb();
    return agents.find(a => a.isActiveForDialer) || null;
}

export async function getAgents(): Promise<Agent[]> {
    let agentsFromDb: Agent[];
    if (dbMode === 'supabase') {
        try {
            const agentsFromSupabase = await supabaseService.getAgentsFromSupabase();
            // Get the active agent state from the local source of truth (IDB)
            const activeAgent = await getActiveDialerAgent();

            const mergedAgents = agentsFromSupabase.map(agent => ({
                ...agent,
                // Apply the locally-stored active state to the fresh data from Supabase
                isActiveForDialer: activeAgent ? agent.id === activeAgent.id : false,
            }));

            // Asynchronously update cache with the correctly merged state
            idbService.upsertAgentsToIdb(mergedAgents).catch(err => console.error("Failed to cache agents:", err));
            agentsFromDb = mergedAgents;
        } catch (error) {
            console.error("Supabase failed to get agents, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB'; // Go offline for this session if this fails
            agentsFromDb = await idbService.getAgentsFromIdb();
        }
    } else {
        agentsFromDb = await idbService.getAgentsFromIdb();
    }

    const isAnyDbAgentActive = agentsFromDb.some(a => a.isActiveForDialer);
    const defaultAgentWithState = { ...AYLA_DEFAULT_AGENT, isActiveForDialer: !isAnyDbAgentActive };
    
    return [defaultAgentWithState, ...agentsFromDb];
}

export async function setActiveDialerAgent(agentId: string): Promise<void> {
    if (agentId === AYLA_DEFAULT_AGENT.id) {
        // To activate the default agent, we just deactivate all other DB-based agents.
        await deactivateActiveDialerAgent();
        return;
    }

    // Update local first for snappy UI, as IDB is the source of truth for this state.
    const agents = await idbService.getAgentsFromIdb();
    const updatedAgents = agents.map(a => ({
        ...a,
        isActiveForDialer: a.id === agentId
    }));
    await idbService.upsertAgentsToIdb(updatedAgents);

    if (dbMode === 'supabase') {
        try {
            // This is a no-op as per supabaseService implementation, but we keep the structure.
            await supabaseService.setActiveDialerAgentInSupabase(agentId);
        } catch (error) {
            console.error("Supabase failed to set active agent", (error as Error).message);
            // We don't revert because IDB is the source of truth for this feature.
            throw error;
        }
    }
}

export async function deactivateActiveDialerAgent(): Promise<void> {
    // Update local first for snappy UI.
    const agents = await idbService.getAgentsFromIdb();
    const updatedAgents = agents.map(a => ({
        ...a,
        isActiveForDialer: false
    }));
    await idbService.upsertAgentsToIdb(updatedAgents);

    if (dbMode === 'supabase') {
        try {
            // This is a no-op as per supabaseService implementation.
            await supabaseService.deactivateActiveDialerAgentInSupabase();
        } catch (error) {
            console.error("Supabase failed to deactivate agent", (error as Error).message);
            throw error;
        }
    }
}

export async function upsertAgents(agents: Agent[]): Promise<void> {
    await idbService.upsertAgentsToIdb(agents); // Always update local first for speed
    if (dbMode === 'supabase') {
        try {
            await supabaseService.upsertAgentsToSupabase(agents);
        } catch (error) {
            console.error("Supabase failed to upsert agents", (error as Error).message);
            // Data is already in IDB, so the app remains consistent.
        }
    }
}

export async function updateAgent(agent: Agent): Promise<void> {
     await idbService.upsertAgentsToIdb([agent]);
     if (dbMode === 'supabase') {
        try {
            await supabaseService.updateAgentInSupabase(agent);
        } catch (error) {
             console.error("Supabase failed to update agent", (error as Error).message);
        }
     }
}

export async function deleteAgent(agentId: string): Promise<void> {
    if (agentId === AYLA_DEFAULT_AGENT.id) {
        console.warn("Attempted to delete the default agent. This action is not allowed.");
        return;
    }
    await idbService.deleteAgentFromIdb(agentId);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.deleteAgentFromSupabase(agentId);
        } catch (error) {
            console.error("Supabase failed to delete agent", (error as Error).message);
            // Potential to add sync logic here for failed deletions
        }
    }
}


// --- VOICES ---
export async function getVoices(): Promise<Voice[]> {
    try {
        const freshVoices = await blandAiService.listVoices();
        
        let customTagsMap = new Map<string, string[]>();
        if (dbMode === 'supabase') {
            try {
                customTagsMap = await supabaseService.getCustomVoiceTags();
            } catch (e) {
                console.warn("Could not fetch custom tags from Supabase. Voices will be displayed without them.", e);
            }
        }
        
        const mergedVoices = freshVoices.map(voice => {
            const customTags = customTagsMap.get(voice.id) || [];
            // Merge and deduplicate tags
            const allTags = [...new Set([...(voice.tags || []), ...customTags])]; 
            return { ...voice, tags: allTags };
        });

        // Asynchronously update caches, don't block the UI
        upsertVoices(mergedVoices).catch(err => console.error("Failed to cache voices:", err));
        return mergedVoices;
    } catch (error) {
        console.error("Failed to fetch fresh voices, falling back to IDB", (error as Error).message);
        // Fallback to local cache if API fails
        return idbService.getVoicesFromIdb();
    }
}

export async function upsertVoices(voices: Voice[]): Promise<void> {
    // Cache voices to IDB only.
    await idbService.upsertVoicesToIdb(voices);
}

export const generateVoiceSample = async (voiceId: string, text: string, language: string): Promise<Blob> => {
    // This function calls the Bland AI service to generate a voice sample using the voice's unique ID.
    return blandAiService.generateVoiceSample(voiceId, text, language);
};

// New HuggingFace TTS functions
export const generateHuggingFaceTts = async (text: string, voiceId: string = 'default', language: string = 'en'): Promise<Blob> => {
    const { generateHuggingFaceTts } = await import('./huggingfaceTtsService');
    return generateHuggingFaceTts(text, voiceId, language);
};

export const generateIndexTts2 = async (text: string, voiceId: string = 'default'): Promise<Blob> => {
    const { generateIndexTts2 } = await import('./huggingfaceTtsService');
    return generateIndexTts2(text, voiceId);
};

export const cloneVoiceWithSesame = async (text: string, audioSampleUrl: string, language: string = 'en'): Promise<Blob> => {
    const { cloneVoiceWithSesame } = await import('./huggingfaceTtsService');
    return cloneVoiceWithSesame(text, audioSampleUrl, language);
};

// New function to generate voice sample and upload to Supabase
export const generateAndUploadVoiceSample = async (
    voiceId: string, 
    voiceName: string,
    text: string, 
    language: string
): Promise<string> => {
    // This function generates a voice sample and uploads it to Supabase storage
    return blandAiService.generateAndUploadVoiceSample(voiceId, voiceName, text, language);
};


export const generateTtsWithGemini = geminiService.generateTtsWithGemini;

export async function saveEmotionTagForVoice(voiceId: string, emotionTag: string): Promise<void> {
    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveEmotionTagForVoice(voiceId, emotionTag);
        } catch (error) {
            console.error("Supabase failed to save emotion tag", (error as Error).message);
            throw error; // Re-throw to be caught in the UI
        }
    } else {
        // This feature is online-only as it requires saving to a specific table.
        console.warn("Cannot save emotion tag in offline mode.");
        throw new Error("This feature requires an online connection.");
    }
}

export async function updateVoiceTags(voiceId: string, newTags: string[]): Promise<void> {
    // Differentiate between API tags and custom tags to save only the custom ones.
    const freshVoices = await blandAiService.listVoices();
    const targetVoice = freshVoices.find(v => v.id === voiceId);
    const baseTags = targetVoice?.tags || [];

    const customTags = newTags.filter(tag => !baseTags.includes(tag));
    
    if (dbMode === 'supabase') {
        try {
            await supabaseService.updateCustomVoiceTags(voiceId, customTags);
        } catch (error) {
            console.error("Supabase failed to update voice tags", (error as Error).message);
            throw error;
        }
    }

    // Update the local IDB cache for immediate UI feedback and offline persistence.
    const voicesFromIdb = await idbService.getVoicesFromIdb();
    const updatedVoices = voicesFromIdb.map(v => 
        v.id === voiceId ? { ...v, tags: newTags } : v
    );
    await idbService.upsertVoicesToIdb(updatedVoices);
}


// --- CALL LOGS ---
export async function getCallLogs(): Promise<CallLog[]> {
    if (dbMode === 'supabase') {
        try {
            const logs = await supabaseService.getCallLogsFromSupabase();
            idbService.upsertCallLogsToIdb(logs).catch(err => console.error("Failed to cache call logs:", err));
            return logs;
        } catch (error) {
            console.error("Supabase failed to get call logs, falling back to IDB", (error as Error).message);
            dbMode = 'indexedDB';
            return idbService.getCallLogsFromIdb();
        }
    }
    return idbService.getCallLogsFromIdb();
}

export async function upsertCallLogs(logs: CallLog[]): Promise<void> {
    await idbService.upsertCallLogsToIdb(logs);
    if (dbMode === 'supabase') {
        try {
            await supabaseService.upsertCallLogsToSupabase(logs);
        } catch (error) {
            console.error("Supabase failed to upsert call logs", (error as Error).message);
        }
    }
}

// --- TTS GENERATIONS ---
export async function getTtsGenerations(): Promise<TtsGeneration[]> {
    // This feature relies exclusively on IndexedDB.
    return idbService.getTtsGenerationsFromIdb();
}

export async function saveTtsGeneration(generationData: {
    input_text: string;
    audio_url: string;
}): Promise<TtsGeneration> {
    // We create a local-only record.
    const newGeneration: TtsGeneration = {
        ...generationData,
        id: `local-${Date.now()}`,
        created_at: new Date().toISOString(),
    };
    
    // Always write to IDB.
    await idbService.upsertTtsGenerationsToIdb([newGeneration]);
    return newGeneration;
}

// --- CHATBOT MESSAGES ---
export async function getChatbotMessages(): Promise<ChatMessage[]> {
    // Chat history is managed exclusively via IndexedDB.
    return idbService.getChatbotMessagesFromIdb();
}

export async function saveChatMessage(message: ChatMessage): Promise<void> {
    // Chat messages are saved exclusively to IndexedDB.
    await idbService.upsertChatbotMessagesToIdb([message]);
}

export async function clearChatbotMessages(): Promise<void> {
    // This function only clears messages from IndexedDB.
    await idbService.clearChatbotMessagesFromIdb();
}

// --- FEEDBACK ---
export async function submitFeedback(feedbackText: string): Promise<void> {
    const newFeedback: Feedback = {
        id: `feedback-${Date.now()}`,
        created_at: new Date().toISOString(),
        feedback_text: feedbackText,
    };

    await idbService.upsertFeedbackToIdb([newFeedback]);

    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveFeedbackToSupabase(feedbackText);
        } catch (error) {
            console.error("Supabase failed to save feedback, but it's saved locally.", (error as Error).message);
            // Don't rethrow, as the user experience should be "success" since it's cached.
        }
    }
}

// --- AGENT FEEDBACK ---
export async function submitAgentFeedback(
    agentId: string,
    sessionId: string,
    transcript: LiveTranscript[],
    feedbackText: string
): Promise<void> {
    const newFeedback: AgentFeedback = {
        id: `agent-feedback-${sessionId}`,
        created_at: new Date().toISOString(),
        agent_id: agentId,
        session_id: sessionId,
        transcript,
        feedback_text: feedbackText,
    };

    await idbService.upsertAgentFeedbackToIdb([newFeedback]);

    if (dbMode === 'supabase') {
        try {
            await supabaseService.saveAgentFeedbackToSupabase(newFeedback);
        } catch (error) {
            console.error("Supabase failed to save agent feedback, but it's saved locally.", (error as Error).message);
            // Don't rethrow
        }
    }
}

// --- CRM DATA ---
export async function getCrmBookings(): Promise<CrmBooking[]> {
    return crmService.getBookings();
}

export async function createCrmBooking(booking: CrmBooking): Promise<CrmBooking> {
    // The service might throw, let the UI handle it.
    return crmService.addBooking(booking);
}

export async function updateCrmBooking(pnr: string, updates: Partial<CrmBooking>): Promise<CrmBooking> {
    return crmService.updateBooking(pnr, updates);
}

export async function deleteCrmBooking(pnr: string): Promise<void> {
    return crmService.deleteBooking(pnr);
}
