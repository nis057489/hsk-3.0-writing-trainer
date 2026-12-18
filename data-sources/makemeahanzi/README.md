# Make Me a Hanzi decomposition data

`dictionary.txt` is copied unmodified from
<https://github.com/skishore/makemeahanzi> at commit
`bddc96d41bef78427ed0e034e9f7e31d71fd1b92`. It is licensed under the GNU Lesser
General Public License v3 or later (see `LGPL` and `COPYING`).

`scripts/hanzi.mjs` reads only the `decomposition`, `matches`, `radical`,
`pinyin` and `definition` fields to build `src/data/hanzi/characters.json`. The
`etymology` field is deliberately not used: the trainer does not present
character origin stories.

Stroke graphics come from the `hanzi-writer-data` npm package, which is derived
from the same project and licensed under the Arphic Public License
(`node_modules/hanzi-writer-data/ARPHICPL.TXT`, copied to `public/licenses/`).
