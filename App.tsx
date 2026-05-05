import React, { useState, useCallback, useRef } from 'react';
import { AnnouncementContent, GameState, Question } from './types';
import { generateAnnouncementAndQuestions, generateSpeech } from './services/geminiService';

// --- Helper Functions for Audio ---

// Decodes a base64 string into a Uint8Array.
function decode(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Decodes raw PCM audio data into an AudioBuffer for playback.
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}


// --- UI Components (Defined outside App to prevent re-creation on re-renders) ---

const SpeakerIcon: React.FC<{ isPlaying: boolean; className?: string }> = ({ isPlaying, className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className || "w-6 h-6"}>
    {isPlaying ? (
      <path strokeLinecap="round" strokeLinejoin="round" d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
    ) : (
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z" />
    )}
  </svg>
);


interface AudioPlayerProps {
  audioData: string | null;
}
const AudioPlayer: React.FC<AudioPlayerProps> = ({ audioData }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const playAudio = async () => {
    if (!audioData || isPlaying) return;

    try {
      setIsPlaying(true);
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      const audioContext = audioContextRef.current;

      const audioBuffer = await decodeAudioData(
        decode(audioData),
        audioContext,
        24000,
        1,
      );

      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.onended = () => {
        setIsPlaying(false);
        audioSourceRef.current = null;
      };
      source.start();
      audioSourceRef.current = source;
    } catch (error) {
      console.error("Failed to play audio:", error);
      setIsPlaying(false);
    }
  };
  
  return (
    <div className="flex flex-col items-center space-y-4">
      <button 
        onClick={playAudio} 
        disabled={!audioData || isPlaying}
        className="flex items-center justify-center w-24 h-24 rounded-full bg-blue-600 text-white shadow-lg transition-all duration-300 ease-in-out hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300 disabled:bg-slate-400 disabled:cursor-not-allowed transform hover:scale-105 disabled:transform-none"
      >
        <SpeakerIcon isPlaying={isPlaying} className="w-12 h-12" />
      </button>
      <p className="text-slate-600 dark:text-slate-400 font-medium">Listen to the Announcement</p>
    </div>
  );
};


interface QuestionCardProps {
  question: Question;
  questionIndex: number;
  userAnswer: string | undefined;
  feedback: boolean | undefined;
  onAnswerSelect: (questionIndex: number, answer: string) => void;
  isSubmitted: boolean;
}

const QuestionCard: React.FC<QuestionCardProps> = ({ question, questionIndex, userAnswer, feedback, onAnswerSelect, isSubmitted }) => {
  const getOptionClasses = (option: string) => {
    let baseClasses = "w-full text-left p-4 my-2 border rounded-lg transition-colors duration-200";
    if (!isSubmitted) {
      return `${baseClasses} ${userAnswer === option ? 'bg-blue-100 dark:bg-blue-900 border-blue-500' : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'}`;
    } else {
      const isCorrect = option === question.correctAnswer;
      const isSelected = option === userAnswer;
      if (isCorrect) {
        return `${baseClasses} bg-green-100 dark:bg-green-900 border-green-500 text-green-800 dark:text-green-300`;
      }
      if (isSelected && !isCorrect) {
        return `${baseClasses} bg-red-100 dark:bg-red-900 border-red-500 text-red-800 dark:text-red-300`;
      }
      return `${baseClasses} bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400`;
    }
  };

  return (
    <div className="w-full p-6 bg-white dark:bg-slate-800 rounded-xl shadow-md">
      <h3 className="font-semibold text-lg text-slate-800 dark:text-slate-200 mb-4">{question.questionText}</h3>
      <div>
        {question.options.map((option, index) => (
          <button
            key={index}
            onClick={() => onAnswerSelect(questionIndex, option)}
            disabled={isSubmitted}
            className={getOptionClasses(option)}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
};


// --- Main App Component ---

export default function App() {
  const [gameState, setGameState] = useState<GameState>(GameState.Idle);
  const [announcementContent, setAnnouncementContent] = useState<AnnouncementContent | null>(null);
  const [audioData, setAudioData] = useState<string | null>(null);
  const [userAnswers, setUserAnswers] = useState<{ [key: number]: string }>({});
  const [feedback, setFeedback] = useState<{ [key: number]: boolean }>({});
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = useCallback(async () => {
    setGameState(GameState.Loading);
    setError(null);
    setAnnouncementContent(null);
    setAudioData(null);
    setUserAnswers({});
    setFeedback({});

    try {
      const content = await generateAnnouncementAndQuestions();
      setAnnouncementContent(content);
      const audio = await generateSpeech(content.announcementText);
      setAudioData(audio);
      setGameState(GameState.ReadyToListen);
    } catch (err) {
      console.error(err);
      setError("Failed to generate announcement. Please check your API key and try again.");
      setGameState(GameState.Error);
    }
  }, []);

  const handleAnswerSelect = (questionIndex: number, answer: string) => {
    setUserAnswers(prev => ({ ...prev, [questionIndex]: answer }));
  };

  const handleStartAnswering = () => {
    setGameState(GameState.Answering);
  };
  
  const handleSubmit = () => {
    if (!announcementContent) return;
    const newFeedback: { [key: number]: boolean } = {};
    announcementContent.questions.forEach((q, index) => {
      newFeedback[index] = userAnswers[index] === q.correctAnswer;
    });
    setFeedback(newFeedback);
    setGameState(GameState.Answered);
  };

  const renderContent = () => {
    switch (gameState) {
      case GameState.Idle:
      case GameState.Error:
        return (
          <div className="text-center">
             <h1 className="text-3xl sm:text-4xl font-bold text-slate-800 dark:text-white mb-2">Listening Comprehension Practice</h1>
            <p className="text-slate-600 dark:text-slate-400 mb-8 max-w-2xl mx-auto">Click the button below to generate a short academic announcement. Listen carefully, then answer two questions to test your understanding.</p>
            {error && <p className="text-red-500 dark:text-red-400 my-4 bg-red-100 dark:bg-red-900 p-3 rounded-lg">{error}</p>}
            <button onClick={handleGenerate} className="bg-blue-600 text-white font-bold py-3 px-8 rounded-full shadow-lg transition-transform transform hover:scale-105 hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300">
              Generate Announcement
            </button>
          </div>
        );
      case GameState.Loading:
        return (
          <div className="flex flex-col items-center justify-center space-y-4">
            <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-slate-600 dark:text-slate-300 text-lg">Generating announcement and audio...</p>
          </div>
        );
      case GameState.ReadyToListen:
        return (
          <div className="w-full max-w-4xl mx-auto space-y-8 text-center">
            <AudioPlayer audioData={audioData} />
            <button 
              onClick={handleStartAnswering} 
              className="bg-green-600 text-white font-bold py-3 px-10 rounded-full shadow-lg transition-transform transform hover:scale-105 hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-300">
              I'm ready to Answer
            </button>
          </div>
        );
      case GameState.Answering:
      case GameState.Answered:
        if (!announcementContent) return null;
        const isAllAnswered = Object.keys(userAnswers).length === announcementContent.questions.length;

        return (
          <div className="w-full max-w-4xl mx-auto space-y-8">
            <AudioPlayer audioData={audioData} />
            <div className="space-y-6">
              {announcementContent.questions.map((q, index) => (
                <QuestionCard 
                  key={index}
                  question={q}
                  questionIndex={index}
                  userAnswer={userAnswers[index]}
                  feedback={feedback[index]}
                  onAnswerSelect={handleAnswerSelect}
                  isSubmitted={gameState === GameState.Answered}
                />
              ))}
            </div>
            <div className="text-center pt-4">
              {gameState === GameState.Answering && (
                 <button 
                  onClick={handleSubmit} 
                  disabled={!isAllAnswered}
                  className="bg-green-600 text-white font-bold py-3 px-10 rounded-full shadow-lg transition-transform transform hover:scale-105 hover:bg-green-700 focus:outline-none focus:ring-4 focus:ring-green-300 disabled:bg-slate-400 disabled:cursor-not-allowed disabled:transform-none">
                  Submit Answers
                </button>
              )}
               {gameState === GameState.Answered && (
                 <button 
                  onClick={handleGenerate} 
                  className="bg-blue-600 text-white font-bold py-3 px-10 rounded-full shadow-lg transition-transform transform hover:scale-105 hover:bg-blue-700 focus:outline-none focus:ring-4 focus:ring-blue-300">
                  Try Another
                </button>
              )}
            </div>
          </div>
        );
    }
  };

  return (
    <main className="min-h-screen w-full flex items-center justify-center bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-4 sm:p-6">
      <div className="w-full max-w-4xl p-6 sm:p-8 bg-slate-50 dark:bg-slate-800/50 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700">
        {renderContent()}
      </div>
    </main>
  );
}
