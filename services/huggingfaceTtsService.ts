// Lightweight HuggingFace TTS Service for voice cloning
// Uses Sesame CSM-1b model for high-quality voice cloning

const HUGGINGFACE_API_URL = 'https://api-inference.huggingface.co/models/sesame/csm-1b';
const HUGGINGFACE_TOKEN = 'hf_your_token_here'; // Replace with actual token

interface HuggingFaceTtsRequest {
    inputs: string;
    parameters: {
        voice?: string;
        language?: string;
        speed?: number;
    };
}

interface HuggingFaceTtsResponse {
    audio: ArrayBuffer;
}

export const generateHuggingFaceTts = async (
    text: string,
    voiceId: string = 'default',
    language: string = 'en'
): Promise<Blob> => {
    try {
        const requestBody: HuggingFaceTtsRequest = {
            inputs: text,
            parameters: {
                voice: voiceId,
                language: language,
                speed: 1.0
            }
        };

        const response = await fetch(HUGGINGFACE_API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${HUGGINGFACE_TOKEN}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            throw new Error(`HuggingFace API error: ${response.status} ${response.statusText}`);
        }

        // The API returns audio data directly
        const audioBuffer = await response.arrayBuffer();
        const audioBlob = new Blob([audioBuffer], { type: 'audio/wav' });
        
        return audioBlob;
    } catch (error) {
        console.error('HuggingFace TTS Service Error:', error);
        throw new Error('Failed to generate TTS audio with HuggingFace');
    }
};

// Alternative lightweight TTS using IndexTTS2
export const generateIndexTts2 = async (
    text: string,
    voiceId: string = 'default'
): Promise<Blob> => {
    try {
        const response = await fetch('https://api-inference.huggingface.co/models/hexgrad/index-tts2', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${HUGGINGFACE_TOKEN}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                inputs: text,
                parameters: {
                    voice: voiceId,
                    language: 'en'
                }
            })
        });

        if (!response.ok) {
            throw new Error(`IndexTTS2 API error: ${response.status} ${response.statusText}`);
        }

        const audioBuffer = await response.arrayBuffer();
        const audioBlob = new Blob([audioBuffer], { type: 'audio/wav' });
        
        return audioBlob;
    } catch (error) {
        console.error('IndexTTS2 Service Error:', error);
        throw new Error('Failed to generate TTS audio with IndexTTS2');
    }
};

// Voice cloning function using Sesame CSM-1b
export const cloneVoiceWithSesame = async (
    text: string,
    audioSampleUrl: string,
    language: string = 'en'
): Promise<Blob> => {
    try {
        // First, we need to upload the audio sample to HuggingFace
        const audioResponse = await fetch(audioSampleUrl);
        const audioBlob = await audioResponse.blob();
        
        // Convert blob to base64 for API
        const reader = new FileReader();
        const base64Audio = await new Promise<string>((resolve) => {
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(audioBlob);
        });

        const response = await fetch(`${HUGGINGFACE_API_URL}/clone`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${HUGGINGFACE_TOKEN}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                inputs: text,
                parameters: {
                    voice_sample: base64Audio,
                    language: language
                }
            })
        });

        if (!response.ok) {
            throw new Error(`Voice cloning error: ${response.status} ${response.statusText}`);
        }

        const audioBuffer = await response.arrayBuffer();
        return new Blob([audioBuffer], { type: 'audio/wav' });
    } catch (error) {
        console.error('Voice Cloning Error:', error);
        throw new Error('Failed to clone voice with Sesame CSM-1b');
    }
};
