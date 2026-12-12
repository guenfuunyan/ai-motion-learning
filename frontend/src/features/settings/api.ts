import { apiRequest } from '../../shared/api/http';

export interface PushSettings {
    likeComment: boolean;
    fromFriends: boolean;
    requestedFriend: boolean;
    suggestedFriend: boolean;
    birthday: boolean;
    video: boolean;
    report: boolean;
    soundOn: boolean;
    notificationOn: boolean;
    vibrantOn: boolean;
    ledOn: boolean;
}

export const DEFAULT_PUSH_SETTINGS: PushSettings = {
    likeComment: true,
    fromFriends: true,
    requestedFriend: true,
    suggestedFriend: true,
    birthday: false,
    video: true,
    report: true,
    soundOn: true,
    notificationOn: true,
    vibrantOn: true,
    ledOn: true,
};

const isOn = (value: unknown, fallback: boolean) =>
    value === undefined || value === null ? fallback : value === '1' || value === 1 || value === true;

export function normalizePushSettings(raw: Record<string, unknown> | null | undefined): PushSettings {
    const r = raw ?? {};
    return {
        likeComment: isOn(r.likeComment, DEFAULT_PUSH_SETTINGS.likeComment),
        fromFriends: isOn(r.fromFriends, DEFAULT_PUSH_SETTINGS.fromFriends),
        requestedFriend: isOn(r.requestedFriend, DEFAULT_PUSH_SETTINGS.requestedFriend),
        suggestedFriend: isOn(r.suggestedFriend, DEFAULT_PUSH_SETTINGS.suggestedFriend),
        birthday: isOn(r.birthday, DEFAULT_PUSH_SETTINGS.birthday),
        video: isOn(r.video, DEFAULT_PUSH_SETTINGS.video),
        report: isOn(r.report, DEFAULT_PUSH_SETTINGS.report),
        soundOn: isOn(r.soundOn, DEFAULT_PUSH_SETTINGS.soundOn),
        notificationOn: isOn(r.notificationOn, DEFAULT_PUSH_SETTINGS.notificationOn),
        vibrantOn: isOn(r.vibrantOn, DEFAULT_PUSH_SETTINGS.vibrantOn),
        ledOn: isOn(r.ledOn, DEFAULT_PUSH_SETTINGS.ledOn),
    };
}

export async function getPushSettings(): Promise<PushSettings> {
    const data = await apiRequest<Record<string, unknown>>('get_push_settings');
    return normalizePushSettings(data);
}

const bit = (v: boolean) => (v ? '1' : '0');

export async function setPushSettings(settings: PushSettings): Promise<void> {
    await apiRequest('set_push_settings', {
        body: {
            likeComment: bit(settings.likeComment),
            fromFriends: bit(settings.fromFriends),
            requestedFriend: bit(settings.requestedFriend),
            suggestedFriend: bit(settings.suggestedFriend),
            birthday: bit(settings.birthday),
            video: bit(settings.video),
            report: bit(settings.report),
            soundOn: bit(settings.soundOn),
            notificationOn: bit(settings.notificationOn),
            vibrantOn: bit(settings.vibrantOn),
            ledOn: bit(settings.ledOn),
        },
    });
}
