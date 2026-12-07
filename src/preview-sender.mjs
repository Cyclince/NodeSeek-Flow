// For about:blank, query the exact document; never trust a caller-supplied URL.

// Verify parent, account and post ownership before accessing user data.

export async function resolvePreviewSender(sender, extensionId, account, sendMessage) {
  if (sender?.url !== 'about:blank') return sender;
  if (sender.id !== extensionId || !Number.isInteger(sender.frameId) || sender.frameId <= 0
    || !Number.isInteger(sender.tab?.id) || sender.tab.id < 0 || sender.tab.incognito
    || typeof sender.documentId !== 'string' || !sender.documentId
    || !['https://www.nodeseek.com', 'https://nodeseek.com'].includes(sender.origin)
    || typeof account !== 'string') return sender;
  try {
    const reply = await sendMessage(sender.tab.id, {type:'preview:describe-document', account},
      {frameId:sender.frameId, documentId:sender.documentId});
    const url = new URL(reply?.href);
    if (url.origin !== sender.origin || url.username || url.password
      || !/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(url.pathname)) return sender;
    return {...sender, url:url.href};
  } catch {
    return sender;
  }
}
