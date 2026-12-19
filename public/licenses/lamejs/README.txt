Ghiền Audio — MP3 encoder notices and source
==========================================

Ghiền Audio uses the unmodified @breezystack/lamejs 1.2.7 library to encode
browser-local PCM audio as MP3. Encoding runs in a separate browser worker.
Audio is not sent to a conversion service.

Attribution and license
-----------------------
Original JavaScript encoder: Alex Zhukov, https://github.com/zhuker/lamejs
ES module/TypeScript fork published as: @breezystack/lamejs
Fork repository: https://github.com/gideonstele/lamejs
(The package's repository URL, https://github.com/shijinyu/lamejs, redirects there.)
LAME project: https://lame.sourceforge.io/

The package declares LGPL-3.0. This directory includes:
- UPSTREAM-LICENSE.txt: the notice shipped with the installed package, unchanged.
- LGPL-3.0.txt: GNU Lesser General Public License version 3.
- GPL-3.0.txt: GNU General Public License version 3, incorporated by LGPL version 3.

The encoder is provided without warranty; see the license texts for the terms.
The separate licenses do not change the license of unrelated application code.

Exact version and corresponding source
-------------------------------------
Installed package: @breezystack/lamejs@1.2.7
Registry metadata: https://registry.npmjs.org/@breezystack%2flamejs/1.2.7
Package archive: https://registry.npmjs.org/@breezystack/lamejs/-/lamejs-1.2.7.tgz
Package SHA-512 (npm integrity):
sha512-6wc7ck65ctA75Hq7FYHTtTvGnYs6msgdxiSUICQ+A01nVOWg6rqouZB8IdyteRlfpYYiFovkf67dIeOgWIUzTA==

The registry's gitHead is:
1fb0ef5fa177413107e2e107d054a9b994e3f79c

Full upstream source at that commit, including build files and upstream tests:
https://github.com/gideonstele/lamejs/tree/1fb0ef5fa177413107e2e107d054a9b994e3f79c

A copy is served alongside this notice:
./lamejs-source-1fb0ef5.zip
Archive SHA-256:
ef92276e7cc1f8af11b2b332039d95551919df230e6af94a100da8a873c6cdca
Original archive URL:
https://codeload.github.com/gideonstele/lamejs/zip/1fb0ef5fa177413107e2e107d054a9b994e3f79c

The unmodified archive contains source, package.json, the upstream lockfile and
Vite build configuration. It is provided here because the npm package primarily
contains the compiled library. No encoder implementation changes were made.

The small Ghiền Audio worker wrapper is also supplied here as:
./mp3-worker-source.ts
It is a verbatim copy of features/production/client/mp3.worker.ts from this
release. This wrapper copy is provided under LGPL-3.0 to permit modification
and rebuilding together with the encoder.

Replace or rebuild the encoder
-----------------------------
1. Download and unpack lamejs-source-1fb0ef5.zip into a working directory.
   In that source directory, install the upstream build dependencies and build:

     npm install
     npm run build
     npm pack

   The library's package.json and vite.config.ts define its ES module and IIFE
   outputs. The result exports Mp3Encoder(channels, sampleRate, kbps), with
   encodeBuffer(Int16Array) and flush(). Keep that interface when replacing it.

2. In a checkout of Ghiền Audio, install the resulting local package archive:

     npm install /absolute/path/to/breezystack-lamejs-1.2.7.tgz
     npm run typecheck
     npm run build

   App repository: https://github.com/FuryGhost-xv/ghien-audio
   The worker source is features/production/client/mp3.worker.ts. If that file
   is absent in an older checkout, the exact release wrapper is supplied above.
   The app uses Vite's worker build through an import ending in ?worker,
   followed by new Mp3Worker(). Rebuilding replaces the separately
   emitted worker asset; it does not require changing the TTS service or keys.

3. To build just a replacement worker without the rest of Ghiền Audio, place
   mp3-worker-source.ts in an empty working directory with the modified encoder
   package installed. A standard TypeScript-capable browser bundler can bundle
   that file as a module worker. Its complete interface is:

   Input:  postMessage(Blob[]) containing PCM16 little-endian, mono, 24000 Hz.
   Output: { audio: Blob } with MIME audio/mpeg, or { error: string }.

   The wrapper encodes at 96 kbps and flushes once after all input parts. Replace
   the app's generated worker asset with that module or point its Worker URL at
   it in a local build. The player consumes the returned Blob without a private
   protocol or additional library.

License text sources
--------------------
https://www.gnu.org/licenses/lgpl-3.0.txt
https://www.gnu.org/licenses/gpl-3.0.txt
