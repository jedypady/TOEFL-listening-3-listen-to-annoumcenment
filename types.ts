export interface Question {
  questionText: string;
  options: string[];
  correctAnswer: string;
}

export interface AnnouncementContent {
  announcementText: string;
  questions: Question[];
}

export enum GameState {
  Idle = 'idle',
  Loading = 'loading',
  ReadyToListen = 'readyToListen',
  Answering = 'answering',
  Answered = 'answered',
  Error = 'error',
}
