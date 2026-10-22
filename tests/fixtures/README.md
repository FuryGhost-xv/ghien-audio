# Fixture MP3 local

`silence.mp3` là 20 giây im lặng do FFmpeg/libmp3lame tạo cho E2E, không chứa tiếng nói, âm nhạc hoặc nội dung truyện của người dùng. Không cần cài FFmpeg để chạy lại test vì fixture được lưu trong Git.

Lệnh tạo: `ffmpeg -f lavfi -i anullsrc=r=44100:cl=mono -t 20 -c:a libmp3lame -b:a 32k silence.mp3`.

Fixture chứng minh decode/playback/seek/persistence MP3 trong Chromium và media Range của Worker local; không thay nghiệm thu chất lượng giọng đọc, nội dung dịch/TTS hoặc UAT với người thật.
