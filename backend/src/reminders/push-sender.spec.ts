import { Logger } from '@nestjs/common'
import type { ConfigService } from '@nestjs/config'
import { sendNotification, WebPushError } from 'web-push'
import { PushSender } from './push-sender'

vi.mock('web-push', async (importOriginal) => ({
  ...(await importOriginal<typeof import('web-push')>()),
  sendNotification: vi.fn(),
}))

const KEYS = {
  VAPID_PUBLIC_KEY: 'BPublicKey',
  VAPID_PRIVATE_KEY: 'private-key',
  VAPID_SUBJECT: 'mailto:teacher@example.com',
}

/** A ConfigService that knows only `values`. */
function configWith(values: Record<string, string>): ConfigService {
  return { get: (name: string) => values[name] } as unknown as ConfigService
}

const target = { endpoint: 'https://push.example/abc', p256dh: 'p256dh-key', auth: 'auth-secret' }
const message = { title: 'Time to review', body: '2 words are waiting', url: '/app/review' }

describe('PushSender', () => {
  beforeEach(() => {
    vi.mocked(sendNotification).mockReset()
  })

  it('is set up once the three VAPID settings are there, and gives the public key', () => {
    expect(new PushSender(configWith(KEYS)).publicKey).toBe('BPublicKey')
  })

  it('is not set up when any VAPID setting is missing or blank', () => {
    expect(new PushSender(configWith({})).publicKey).toBeNull()
    expect(new PushSender(configWith({ ...KEYS, VAPID_PRIVATE_KEY: '  ' })).publicKey).toBeNull()
    expect(new PushSender(configWith({ ...KEYS, VAPID_SUBJECT: '' })).publicKey).toBeNull()
  })

  it('sends the message as JSON, signed with the VAPID keys', async () => {
    vi.mocked(sendNotification).mockResolvedValue({ statusCode: 201, body: '', headers: {} })
    const sender = new PushSender(configWith(KEYS))

    await expect(sender.send(target, message)).resolves.toBe('sent')
    const [subscription, payload, options] = vi.mocked(sendNotification).mock.calls[0]
    expect(subscription).toEqual({
      endpoint: target.endpoint,
      keys: { p256dh: 'p256dh-key', auth: 'auth-secret' },
    })
    expect(JSON.parse(payload as string)).toEqual(message)
    expect(options?.vapidDetails).toEqual({
      subject: 'mailto:teacher@example.com',
      publicKey: 'BPublicKey',
      privateKey: 'private-key',
    })
  })

  it('reports a subscription the push service no longer knows (404, 410) as gone', async () => {
    const sender = new PushSender(configWith(KEYS))
    for (const status of [404, 410]) {
      vi.mocked(sendNotification).mockRejectedValueOnce(
        new WebPushError('Gone', status, {}, '', target.endpoint),
      )
      await expect(sender.send(target, message)).resolves.toBe('gone')
    }
  })

  it('reports any other trouble as failed, to try again next time, and logs it', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    const sender = new PushSender(configWith(KEYS))
    vi.mocked(sendNotification).mockRejectedValueOnce(
      new WebPushError('Too many', 429, {}, '', target.endpoint),
    )
    await expect(sender.send(target, message)).resolves.toBe('failed')
    vi.mocked(sendNotification).mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND'))
    await expect(sender.send(target, message)).resolves.toBe('failed')
    expect(warn).toHaveBeenCalledTimes(2)
    warn.mockRestore()
  })

  it('sends nothing when it is not set up', async () => {
    await expect(new PushSender(configWith({})).send(target, message)).resolves.toBe('failed')
    expect(sendNotification).not.toHaveBeenCalled()
  })
})
