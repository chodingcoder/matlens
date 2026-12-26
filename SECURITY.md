# Security

matlens does arithmetic on numbers you paste. It has no server of its own, no account and no telemetry.

**The command and the library** read the numbers you give them (an argument, a file named with `@`, piped text, or the clipboard when you pass `--paste`) and print an answer. They open no network connection. There are no runtime dependencies.

**The web page** computes everything in your browser. Its content-security policy allows scripts and styles from the page's own address only and forbids every outgoing request (`connect-src 'none'`), inline script and inline style; `npm run check:browser` confirms in a real browser that the policy is enforced. What you type is kept in the part of the address after `#`, which browsers do not send to the server, and nowhere else. Local storage holds three preferences only: the language, the theme, and the engine last chosen for code.

**A link from "Copy link" contains your numbers.** Anyone you send it to sees them. That is what the button is for; do not share a link to numbers you want to keep to yourself.

**`matlens open`** serves the page's own files, and only those, from this computer to this computer (`127.0.0.1`).

**`matlens mcp`** speaks the Model Context Protocol over standard input and output. Its four tools take numbers and return text and data; they do not read files, run commands or reach the network.

**Pasted text is treated as text.** The page builds its output with text nodes, never with markup from your input, and the browser check pastes markup to make sure it stays text.

To report a vulnerability, please use GitHub's private vulnerability reporting ("Security" tab → "Report a vulnerability") instead of a public issue.
