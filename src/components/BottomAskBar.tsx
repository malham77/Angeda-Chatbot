import React from 'react';
import { Mic, MicOff, Send, Square } from 'lucide-react';
import type { DanceStyle } from '../types/robot';

interface BottomAskBarProps {
  questionInput: string;
  onQuestionChange: (val: string) => void;
  onSubmitQuestion: () => void;
  isListening: boolean;
  voiceSupported: boolean;
  onToggleListen: () => void;
  isLoading: boolean;
  currentSongTitle?: string | null;
  activeDance: DanceStyle | null;
  onStopActivity: () => void;
  errorText: string | null;
  onClearError: () => void;
}

export const BottomAskBar: React.FC<BottomAskBarProps> = ({
  questionInput,
  onQuestionChange,
  onSubmitQuestion,
  isListening,
  voiceSupported,
  onToggleListen,
  isLoading,
  currentSongTitle,
  activeDance,
  onStopActivity,
  errorText,
  onClearError,
}) => {
  return (
    <div className="fixed bottom-3 sm:bottom-5 left-3 right-3 sm:left-6 sm:right-6 z-20 flex flex-col items-center pointer-events-none">
      <div className="w-full max-w-[680px] flex flex-col gap-2">
        {errorText && (
          <div className="pointer-events-auto rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-red-900 shadow-md flex items-center justify-between gap-3 text-xs sm:text-sm">
            <span>{errorText}</span>
            <button
              type="button"
              onClick={onClearError}
              className="px-3 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-900 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitQuestion();
          }}
          className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-white/95 border border-slate-200 shadow-lg p-1.5 sm:p-2"
        >
          {voiceSupported && (
            <button
              type="button"
              onClick={onToggleListen}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[42px] rounded-xl font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 ${
                isListening
                  ? 'bg-red-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
              }`}
              aria-label={isListening ? 'Stop listening' : 'Speak question'}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span className="hidden sm:inline">{isListening ? 'Listening' : 'Speak'}</span>
            </button>
          )}

          <input
            type="text"
            value={questionInput}
            onChange={(e) => onQuestionChange(e.target.value)}
            placeholder={
              isListening
                ? 'Listening... speak to StarBot now!'
                : 'Ask StarBot anything, or request a song...'
            }
            className="flex-1 min-w-0 px-3 py-2 min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1E3A8A]"
          />

          {(currentSongTitle || activeDance) && (
            <button
              type="button"
              onClick={onStopActivity}
              className="inline-flex items-center justify-center gap-1 px-2.5 sm:px-3 py-2 min-h-[42px] rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold whitespace-nowrap shrink-0"
              aria-label="Stop music or dance"
              title="Stop music or dance"
            >
              <Square className="w-4 h-4" />
              <span className="hidden sm:inline">Stop</span>
            </button>
          )}

          <button
            type="submit"
            disabled={isLoading || !questionInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 min-h-[42px] rounded-xl bg-[#1E3A8A] hover:bg-blue-900 text-white font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <Send className="w-4 h-4" />
            <span>{isLoading ? 'Thinking...' : 'Ask'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
