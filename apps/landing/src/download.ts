const link = document.querySelector<HTMLAnchorElement>('#download')
const { userAgent, maxTouchPoints } = navigator
// iPadOS identifies itself as a Mac, but no Mac has a touch screen.
const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
const store = ios ? link?.dataset.ios : /Android/.test(userAgent) ? link?.dataset.android : undefined
if (link && store) link.href = store
export {}
