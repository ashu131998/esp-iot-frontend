/**
 * What a status colour means (good, warn, bad, idle), for the pure rules that pick one. The website draws it
 * (components/ui/simple.tsx, which re-exports it) and so does the phone app (mobile/): its own file, free of React,
 * so the app shares the rules that use it.
 */
export type Tone = 'good' | 'warn' | 'bad' | 'idle';
