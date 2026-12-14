# Empty dictionary bodies (#326)

## Client: en → de switch (pre-merged)

- de answers its files → applied=true shown=de:Hallo asked=[de/index] cache{page={"hello":"Hallo"} root=-} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- de answers 503 for both files → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- de has no files (404) → applied=true shown=de:hello asked=[de/index,de/__root] cache{page=- root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/index,de/__root]
- de answers 200 {} for both files (#326) → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=false shown=en:Hello asked=[de/index,de/__root] cache{page=- root=-} warned=1 | again applied=false asked=[de/index,de/__root] | next tab shown=de:hello asked=[de/index,de/__root,de/__root]
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/index] cache{page={} root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/index,de/__root] cache{page={} root={}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] cache{page=- root={}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/index]
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/index] cache{page={} root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- root fine, page 200 {} → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index,de/__root]
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/index,de/__root] cache{page=- root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[de/index]
- root fine, page 503 → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index,de/__root]
- root fine, page 200 with no body → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index,de/__root]
- 200 with no body for both files → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/index,de/__root] cache{page=- root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[de/index]
- root 200 {}, page 404 → applied=false shown=en:Hello asked=[de/index,de/__root] cache{page=- root=-} warned=1 | again applied=false asked=[de/index,de/__root] | next tab shown=de:hello asked=[de/index,de/__root,de/__root]
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/index] cache{page={"hello":"Hallo"} root=-} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- root 200 {}, page 503 → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- root 404, page 200 {} → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- root 503, page 200 {} → applied=false shown=en:Hello asked=[de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/index] | next tab shown=de:hello asked=[de/index,de/__root]
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/index,de/__root] cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- root 404, page an empty delta → applied=true shown=de:hello asked=[de/index,de/__root] cache{page=- root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/index,de/__root]

## Client: en → de switch (rootDelta)

- de answers its files → applied=true shown=de:Hallo asked=[de/__root,de/index] cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- de answers 503 for both files → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- de has no files (404) → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] cache{page=- root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- de answers 200 {} for both files (#326) → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/__root,de/index] cache{page={} root={}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/__root,de/index] cache{page={} root={}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/__root,de/index] cache{page=- root={}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/index]
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/__root,de/index] cache{page={} root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[]
- root fine, page 200 {} → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root={"hello":"Hallo"}} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/__root,de/index] cache{page=- root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[de/index]
- root fine, page 503 → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root={"hello":"Hallo"}} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 with no body → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root={"hello":"Hallo"}} warned=1 | again applied=false asked=[de/index] | next tab shown=de:Hallo asked=[de/index]
- 200 with no body for both files → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/__root,de/index] cache{page=- root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[de/index]
- root 200 {}, page 404 → applied=false shown=en:Hello asked=[de/__root,de/index,de/__root] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index,de/__root] | next tab shown=de:hello asked=[de/__root,de/index,de/__root,de/__root]
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/__root,de/index] cache{page={"hello":"Hallo"} root=-} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- root 200 {}, page 503 → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root 404, page 200 {} → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root 503, page 200 {} → applied=false shown=en:Hello asked=[de/__root,de/index] cache{page=- root=-} warned=1 | again applied=false asked=[de/__root,de/index] | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/__root,de/index] cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | again applied=true asked=[] | next tab shown=de:Hallo asked=[]
- root 404, page an empty delta → applied=true shown=de:hello asked=[de/__root,de/index] cache{page=- root=-} warned=0 | again applied=true asked=[] | next tab shown=de:hello asked=[de/__root,de/index]

## Client: first render on de/index (pre-merged)

- de answers its files → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page={"hello":"Hallo"} root=-} warned=0 | next tab shown=de:Hallo asked=[]
- de answers 503 for both files → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- de has no files (404) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0 | next tab shown=de:hello asked=[de/index,de/__root]
- de answers 200 {} for both files (#326) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=true shown=de:hello asked=[de/index,de/__root,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root,de/__root]
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page={} root=-} warned=0 | next tab shown=de:hello asked=[]
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page={} root={}} warned=0 | next tab shown=de:hello asked=[]
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root={}} warned=0 | next tab shown=de:hello asked=[de/index]
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page={} root=-} warned=0 | next tab shown=de:hello asked=[]
- root fine, page 200 {} → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 503 → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 with no body → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- 200 with no body for both files → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[de/index]
- root 200 {}, page 404 → applied=true shown=de:hello asked=[de/index,de/__root,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root,de/__root]
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page={"hello":"Hallo"} root=-} warned=0 | next tab shown=de:Hallo asked=[]
- root 200 {}, page 503 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- root 404, page 200 {} → applied=true shown=de:hello asked=[de/index,de/__root] standIn=true cache{page=- root=-} warned=1 | next tab shown=de:hello asked=[de/index,de/__root]
- root 503, page 200 {} → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/index,de/__root]
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[]
- root 404, page an empty delta → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0 | next tab shown=de:hello asked=[de/index,de/__root]

## Client: first render on de/index (rootDelta)

- de answers its files → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=false cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[]
- de answers 503 for both files → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- de has no files (404) → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=0 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- de answers 200 {} for both files (#326) → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/__root,de/index] standIn=false cache{page={} root={}} warned=0 | next tab shown=de:hello asked=[]
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/__root,de/index] standIn=false cache{page={} root={}} warned=0 | next tab shown=de:hello asked=[]
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/__root,de/index] standIn=false cache{page=- root={}} warned=0 | next tab shown=de:hello asked=[de/index]
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/__root,de/index] standIn=false cache{page={} root={"hello":"Hallo"}} warned=0 | next tab shown=de:hello asked=[]
- root fine, page 200 {} → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=false cache{page=- root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 503 → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- root fine, page 200 with no body → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=true cache{page=- root={"hello":"Hallo"}} warned=1 | next tab shown=de:Hallo asked=[de/index]
- 200 with no body for both files → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=false cache{page=- root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[de/index]
- root 200 {}, page 404 → applied=true shown=de:hello asked=[de/__root,de/index,de/__root,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root,de/__root]
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=false cache{page={"hello":"Hallo"} root=-} warned=0 | next tab shown=de:Hallo asked=[]
- root 200 {}, page 503 → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root 404, page 200 {} → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=true cache{page=- root=-} warned=1 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root 503, page 200 {} → applied=true shown=de:hello asked=[de/__root,de/index,de/__root] standIn=false cache{page=- root=-} warned=2 | next tab shown=de:hello asked=[de/__root,de/index,de/__root]
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/__root,de/index] standIn=false cache{page={"hello":"Hallo"} root={"hello":"Hallo"}} warned=0 | next tab shown=de:Hallo asked=[]
- root 404, page an empty delta → applied=true shown=de:hello asked=[de/__root,de/index] standIn=false cache{page=- root=-} warned=0 | next tab shown=de:hello asked=[de/__root,de/index]

## Server: SSR render of de/index through serverLoad (404 and null are null, 503 throws)

- de answers its files → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page=- root=-} warned=0
- de answers 503 for both files → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2
- de has no files (404) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- de answers 200 {} for both files (#326) → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root fine, page 503 → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=true cache{page=- root=-} warned=1
- root fine, page 200 with no body → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=true cache{page=- root=-} warned=1
- 200 with no body for both files → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=2
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page 503 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=true cache{page=- root=-} warned=1
- root 404, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root 503, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 404, page an empty delta → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0

## Server: prerender of de/index through serverLoad (404 and null are null, 503 throws)

- de answers its files → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page=- root=-} warned=0
- de answers 503 for both files → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index] standIn=false cache{page=- root=-} warned=1
- de has no files (404) → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=1
- de answers 200 {} for both files (#326) → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, from a build before the marker: root {}, page {} (read as #326) → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root {}, page mark only (no build writes it: a split root holds its mark) → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, marked: root and page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- a locale with no messages, rootDelta: root and page the root mark only → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root the empty marker, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root fine, page the empty marker → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page 200 null → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root fine, page 503 → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index] standIn=false cache{page=- root=-} warned=1
- root fine, page 200 with no body → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index] standIn=false cache{page=- root=-} warned=1
- 200 with no body for both files → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index] standIn=false cache{page=- root=-} warned=1
- root fine, page 404 → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page 404 → applied=true shown=de:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page fine → applied=true shown=de:Hallo asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root 200 {}, page 503 → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index] standIn=false cache{page=- root=-} warned=1
- root 404, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root 503, page 200 {} → applied=true shown=de:hello asked=[de/index] standIn=false cache{page=- root=-} warned=0
- root fine, page an empty delta (mark only) → applied=true shown=de:Hallo asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=0
- root 404, page an empty delta → applied=threw([i18n] Translation load failed: de index) shown=-:hello asked=[de/index,de/__root] standIn=false cache{page=- root=-} warned=1

## Client: refresh, then reload, on de/index

- host answers the files again → refresh shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index] cache{page={"hello":"Hallo"} root=-} warned=0
- host answers 503 → refresh shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index] cache{page=- root=-} warned=1
- host has no files (404) → refresh shown=de:Hallo asked=[] | reload shown=de:hello asked=[de/index,de/__root] cache{page=- root=-} warned=0
- host answers 200 {} for both files → refresh shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index] cache{page=- root=-} warned=1
- host: root fine, page 200 {} → refresh shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index] cache{page=- root=-} warned=1
- host answers the empty marker for both files → refresh shown=de:Hallo asked=[] | reload shown=de:hello asked=[de/index] cache{page={} root=-} warned=0

## Client: the host recovers after a bad answer to the switch (pre-merged)

- 503 for both files → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index]
- no files (404) → during shown=de:hello | en→de again shown=de:hello asked=[] | next tab shown=de:Hallo asked=[de/index] | reload shown=de:Hallo asked=[de/index]
- 200 {} for both files (#326) → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index]
- root fine, page 200 {} → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index]
- root fine, page 200 with no body → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index]
- root 200 {}, page 404 → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/index]

## Client: the host recovers after a bad answer to the switch (rootDelta)

- 503 for both files → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/__root,de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/__root,de/index]
- no files (404) → during shown=de:hello | en→de again shown=de:hello asked=[] | next tab shown=de:Hallo asked=[de/__root,de/index] | reload shown=de:Hallo asked=[de/__root,de/index]
- 200 {} for both files (#326) → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/__root,de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/__root,de/index]
- root fine, page 200 {} → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/__root,de/index]
- root fine, page 200 with no body → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/__root,de/index]
- root 200 {}, page 404 → during shown=en:Hello | en→de again shown=de:Hallo asked=[de/__root,de/index] | next tab shown=de:Hallo asked=[] | reload shown=de:Hallo asked=[de/__root,de/index]
