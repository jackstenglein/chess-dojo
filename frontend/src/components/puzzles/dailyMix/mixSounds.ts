import { PieceSounds } from '@/board/pgn/boardTools/underboard/settings/ViewerSettings';
import { audio, playSolvedSound, playWrongSound } from '@/components/puzzles/settings/puzzleSounds';
import { Move } from '@jackstenglein/chess';
import { useCallback, useEffect } from 'react';
import { useLocalStorage } from 'usehooks-ts';

/*
 * The sounds of Daily Mix. Like in the Tactics Forger, all of them are made with the Web Audio API,
 * which mixes with music from other apps. A phone would stop the music for an <audio> element.
 */

type File = 'move' | 'capture' | 'check';
const VOLUME = 0.6;
const files: Partial<Record<File, Promise<AudioBuffer>>> = {};

/** Loads a sound of the board. If it can't be loaded, the next call tries again. */
function load(context: AudioContext, file: File): Promise<AudioBuffer> {
    return (files[file] ??= fetch(`/static/board/sounds/${file}.mp3`)
        .then((response) => response.arrayBuffer())
        .then((data) => context.decodeAudioData(data))
        .catch((err: unknown) => {
            files[file] = undefined;
            throw err;
        }));
}

async function play(file: File) {
    try {
        // Called with the player's tap, which is what allows a phone to play this and later sounds.
        const context = audio();
        if (!context) return;
        const source = context.createBufferSource();
        source.buffer = await load(context, file);
        const gain = context.createGain();
        gain.gain.value = VOLUME;
        source.connect(gain).connect(context.destination);
        source.start();
    } catch {
        // No sound is better than an error in the middle of a puzzle.
    }
}

/** Whether Daily Mix plays sounds. Until it is set here, the setting for all boards counts. */
export function useSoundSetting() {
    const [boardSounds] = useLocalStorage<boolean>(PieceSounds.key, PieceSounds.default);
    return useLocalStorage<boolean>('dailyMixSounds', boardSounds);
}

/** Lets sounds play over music on iPhones, for as long as the component is on the page. */
export function useSoundsOverMusic() {
    useEffect(() => {
        const { audioSession } = navigator as { audioSession?: { type: string } };
        if (!audioSession) return;
        const before = audioSession.type;
        audioSession.type = 'ambient';
        return () => {
            // Videos on other pages must go on playing as usual.
            audioSession.type = before;
        };
    }, []);
}

/** Returns functions that play the sound of a move, and of a right or wrong answer. */
export function useMixSounds() {
    const [enabled] = useSoundSetting();

    const playMove = useCallback(
        (move: Move, isCheck: boolean) => {
            if (enabled) void play(isCheck ? 'check' : move.captured ? 'capture' : 'move');
        },
        [enabled],
    );
    const playAnswer = useCallback(
        (correct: boolean) => {
            if (!enabled) return;
            if (correct) playSolvedSound('chord');
            else playWrongSound();
        },
        [enabled],
    );
    return { playMove, playAnswer };
}
