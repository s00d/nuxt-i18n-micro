# Dictionary bodies through each parse

## Client $fetch: a page (root answers {"hello":"Root"})

- valid → {"hello":"Hallo"}
- keys constructor and __proto__ → {"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}
- empty body → threw(TypeError: [i18n] Empty translation payload: de:index)
- whitespace body → {"hello":"Root"}
- {} → threw(TypeError: [i18n] Empty translation payload: de:index)
- marked empty → {}
- HTML shell (text/html) → {"hello":"Root"}
- HTML shell (json type) → {"hello":"Root"}
- invalid JSON → {"hello":"Root"}
- primitive 42 → {"hello":"Root"}
- primitive "x" → {"hello":"Root"}
- null → {"hello":"Root"}
- array → {"hello":"Root"}
- BOM + {} → {"hello":"Hallo"}
- valid (text/plain) → {"hello":"Hallo"}
- valid (application/octet-stream) → {"hello":"Hallo"}
- undefined → {"hello":"Root"}
- " Undefined " → {"hello":"Root"}
- JSON-encoded string → {"hello":"Root"}
- 404 HTML page → {"hello":"Root"}
- 404 JSON error → {"hello":"Root"}
- 503 HTML page → threw(503: [GET] "http://site.test/_locales/index/de/data.json": 503 )

## Client $fetch: the root

- valid → {"hello":"Hallo"}
- keys constructor and __proto__ → {"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}
- empty body → threw(TypeError: [i18n] Empty translation payload: de:__root)
- whitespace body → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- {} → threw(TypeError: [i18n] Empty translation payload: de:__root)
- marked empty → {}
- HTML shell (text/html) → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- HTML shell (json type) → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- invalid JSON → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- primitive 42 → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- primitive "x" → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- null → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- array → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- BOM + {} → {"hello":"Hallo"}
- valid (text/plain) → {"hello":"Hallo"}
- valid (application/octet-stream) → {"hello":"Hallo"}
- undefined → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- " Undefined " → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- JSON-encoded string → threw(TypeError: [i18n] Invalid translation payload: de:__root)
- 404 HTML page → {}
- 404 JSON error → {}
- 503 HTML page → threw(503: [GET] "http://site.test/_locales/__root/de/data.json": 503 )

## Server host fetch

- valid → {"hello":"Hallo"}
- keys constructor and __proto__ → {"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}
- empty body → {}
- whitespace body → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- {} → {}
- marked empty → {"__i18n_empty":1}
- HTML shell (text/html) → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- HTML shell (json type) → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- invalid JSON → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- primitive 42 → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- primitive "x" → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- null → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- array → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- BOM + {} → {"hello":"Hallo"}
- valid (text/plain) → {"hello":"Hallo"}
- valid (application/octet-stream) → {"hello":"Hallo"}
- undefined → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- " Undefined " → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- JSON-encoded string → threw(TypeError: [i18n] Invalid translation payload: /_locales/index/de/data.)
- 404 HTML page → null
- 404 JSON error → null
- 503 HTML page → threw(503: [GET] "http://cdn.test/_locales/index/de/data.json": 503 )

## Assets: production driver

- valid → {"hello":"Hallo"}
- keys constructor and __proto__ → {"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}
- empty body → threw(SyntaxError: "[object Object]" is not valid JSON)
- whitespace body → threw(SyntaxError: Unexpected end of JSON input)
- {} → {}
- marked empty → {"__i18n_empty":1}
- HTML shell (text/html) → threw(SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON)
- HTML shell (json type) → threw(SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON)
- invalid JSON → threw(SyntaxError: Unexpected end of JSON input)
- primitive 42 → {}
- primitive "x" → threw(SyntaxError: [i18n] Not a dictionary: de.json)
- null → null
- array → ["x"]
- BOM + {} → threw(SyntaxError: Unexpected token '﻿', "﻿{"hello":"Hallo"}" is not valid JSON)
- valid (text/plain) → {"hello":"Hallo"}
- valid (application/octet-stream) → {"hello":"Hallo"}
- undefined → threw(SyntaxError: "undefined" is not valid JSON)
- " Undefined " → threw(SyntaxError: Unexpected token 'U', " Undefined " is not valid JSON)
- JSON-encoded string → threw(SyntaxError: [i18n] Not a dictionary: de.json)

## Assets: dev fs driver

- valid → {"hello":"Hallo"}
- keys constructor and __proto__ → {"hello":"Hallo","constructor":{"prototype":{"a":"b"}},"__proto__":{"polluted":"yes"}}
- empty body → threw(SyntaxError: Unexpected end of JSON input)
- whitespace body → threw(SyntaxError: Unexpected end of JSON input)
- {} → {}
- marked empty → {"__i18n_empty":1}
- HTML shell (text/html) → threw(SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON)
- HTML shell (json type) → threw(SyntaxError: Unexpected token '<', "<!doctype "... is not valid JSON)
- invalid JSON → threw(SyntaxError: Unexpected end of JSON input)
- primitive 42 → {}
- primitive "x" → threw(SyntaxError: [i18n] Not a dictionary: de.json)
- null → null
- array → ["x"]
- BOM + {} → threw(SyntaxError: Unexpected token '﻿', "﻿{"hello":"Hallo"}" is not valid JSON)
- valid (text/plain) → {"hello":"Hallo"}
- valid (application/octet-stream) → {"hello":"Hallo"}
- undefined → threw(SyntaxError: "undefined" is not valid JSON)
- " Undefined " → threw(SyntaxError: Unexpected token 'U', " Undefined " is not valid JSON)
- JSON-encoded string → threw(SyntaxError: [i18n] Not a dictionary: de.json)
