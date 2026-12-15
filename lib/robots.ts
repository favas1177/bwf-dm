// Apps open links by themselves to draw a preview. Those visits don't count as a person.
export const isRobot = (ua: string | null) => !ua?.startsWith('Mozilla/') || /bot|crawl|spider|preview|externalhit|externalagent|headless/i.test(ua)
