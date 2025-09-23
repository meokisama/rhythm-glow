import React, { useRef, useEffect, useState } from "react";
import { Mic, MicOff, Play, Pause, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const FFT_SIZE = 1024;
const SMOOTH_RATE = 0.1;
const BOOST_RATE = 1;

const AudioRGBAnalyzer = () => {
  const audioContextRef = useRef(null);
  const analyzerRef = useRef(null);
  const sourceRef = useRef(null);
  const animationRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const [isRecording, setIsRecording] = useState(false);
  const [rgbValues, setRgbValues] = useState({ r: 0, g: 0, b: 0 });
  const [audioFile, setAudioFile] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [visualizerMode, setVisualizerMode] = useState("bars"); // "bars" or "waveform"
  const audioElementRef = useRef(null);

  // Hàm khởi tạo Audio Context và Analyzer
  const initializeAudioContext = async () => {
    try {
      audioContextRef.current = new (window.AudioContext ||
        window.webkitAudioContext)();
      analyzerRef.current = audioContextRef.current.createAnalyser();

      // Cấu hình analyzer
      analyzerRef.current.fftSize = FFT_SIZE;
      analyzerRef.current.smoothingTimeConstant = SMOOTH_RATE;

      return true;
    } catch (error) {
      console.error("Lỗi khởi tạo Audio Context:", error);
      return false;
    }
  };

  // Hàm bắt đầu recording từ microphone
  const startMicrophoneAnalysis = async () => {
    try {
      if (!audioContextRef.current) {
        await initializeAudioContext();
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      sourceRef.current =
        audioContextRef.current.createMediaStreamSource(stream);
      sourceRef.current.connect(analyzerRef.current);

      setIsRecording(true);
      startAnalysis();
    } catch (error) {
      console.error("Lỗi truy cập microphone:", error);
    }
  };

  // Hàm dừng recording
  const stopMicrophoneAnalysis = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    setIsRecording(false);
    stopAnalysis();
  };

  // Hàm phát file audio
  const playAudioFile = async (file) => {
    try {
      if (!audioContextRef.current) {
        await initializeAudioContext();
      }

      // Tạo audio element
      const audio = new Audio();
      audio.src = URL.createObjectURL(file);
      audioElementRef.current = audio;

      // Tạo source từ audio element
      sourceRef.current =
        audioContextRef.current.createMediaElementSource(audio);
      sourceRef.current.connect(analyzerRef.current);
      analyzerRef.current.connect(audioContextRef.current.destination);

      audio.play();
      setIsPlaying(true);

      audio.onended = () => {
        setIsPlaying(false);
        stopAnalysis();
      };

      startAnalysis();
    } catch (error) {
      console.error("Lỗi phát audio:", error);
    }
  };

  // Hàm vẽ visualizer
  const drawVisualizer = (dataArray, bufferLength) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const canvasCtx = canvas.getContext("2d");
    const WIDTH = canvas.width;
    const HEIGHT = canvas.height;

    canvasCtx.clearRect(0, 0, WIDTH, HEIGHT);

    if (visualizerMode === "bars") {
      // Frequency bars visualizer
      const barWidth = (WIDTH / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = (dataArray[i] / 255) * HEIGHT;

        // Gradient color based on frequency
        const hue = (i / bufferLength) * 360;
        canvasCtx.fillStyle = `hsl(${hue}, 70%, 60%)`;

        canvasCtx.fillRect(x, HEIGHT - barHeight, barWidth, barHeight);
        x += barWidth + 1;
      }
    } else {
      // Waveform visualizer
      canvasCtx.lineWidth = 3;
      canvasCtx.strokeStyle = `rgb(${rgbValues.r || 0}, ${rgbValues.g || 100}, ${rgbValues.b || 200})`;
      canvasCtx.beginPath();

      const sliceWidth = WIDTH / bufferLength;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        // Chuyển đổi từ 0-255 sang -1 đến 1, rồi map vào canvas
        const v = (dataArray[i] - 128) / 128;
        const y = (v * HEIGHT) / 2 + HEIGHT / 2;

        if (i === 0) {
          canvasCtx.moveTo(x, y);
        } else {
          canvasCtx.lineTo(x, y);
        }

        x += sliceWidth;
      }

      canvasCtx.stroke();

      // Vẽ đường trung tâm
      canvasCtx.strokeStyle = "rgba(255, 255, 255, 0.3)";
      canvasCtx.lineWidth = 1;
      canvasCtx.beginPath();
      canvasCtx.moveTo(0, HEIGHT / 2);
      canvasCtx.lineTo(WIDTH, HEIGHT / 2);
      canvasCtx.stroke();
    }
  };

  // Hàm gửi command RGB
  const sendRCUCommand = async (r, g, b) => {
    try {
      await window.electronAPI.setMultipleGroupStates([
        [23, r],
        [24, g],
        [25, b],
      ]);
    } catch (error) {
      console.error("Error sending RCU command:", error);
    }
  };

  const lastR = useRef(0);
  const lastG = useRef(0);
  const lastB = useRef(0);
  const lastSendTime = useRef(0);
  const changeThreshold = 5; // RGB phải chênh lệch > changeThreshold
  const minSendInterval = 50; // Khoảng 20 lần/giây

  // Hàm phân tích audio và tạo RGB
  const analyzeAudio = () => {
    if (!analyzerRef.current) return;

    const bufferLength = analyzerRef.current.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    if (visualizerMode === "bars") {
      analyzerRef.current.getByteFrequencyData(dataArray);
    } else {
      analyzerRef.current.getByteTimeDomainData(dataArray);
    }

    // Vẽ visualizer
    drawVisualizer(dataArray, bufferLength);

    if (visualizerMode === "bars") {
      // Chia spectrum thành 3 vùng tần số
      const bassRange = Math.floor(bufferLength * 0.1); // 0-10% (Bass)
      const midRange = Math.floor(bufferLength * 0.4); // 10-40% (Mid)
      const trebleStart = Math.floor(bufferLength * 0.4); // 40-100% (Treble)

      // Tính giá trị trung bình cho mỗi vùng
      let bass = 0,
        mid = 0,
        treble = 0;

      // Bass (Low frequencies) -> Red
      for (let i = 0; i < bassRange; i++) {
        bass += dataArray[i];
      }
      bass = bass / bassRange;

      // Mid frequencies -> Green
      for (let i = bassRange; i < midRange; i++) {
        mid += dataArray[i];
      }
      mid = mid / (midRange - bassRange);

      // Treble (High frequencies) -> Blue
      for (let i = trebleStart; i < bufferLength; i++) {
        treble += dataArray[i];
      }
      treble = treble / (bufferLength - trebleStart);

      const r = Math.min(255, Math.floor(bass * BOOST_RATE));
      const g = Math.min(255, Math.floor(mid * BOOST_RATE));
      const b = Math.min(255, Math.floor(treble * BOOST_RATE));

      // setRgbValues({ r, g, b });
      // sendRCUCommand(r, g, b);

      if (
        (Math.abs(r - lastR.current) > changeThreshold ||
          Math.abs(g - lastG.current) > changeThreshold ||
          Math.abs(b - lastB.current) > changeThreshold) &&
        Date.now() - lastSendTime.current > minSendInterval
      ) {
        setRgbValues({ r, g, b });
        sendRCUCommand(r, g, b);
        lastR.current = r;
        lastG.current = g;
        lastB.current = b;
        lastSendTime.current = Date.now();
      }
    }

    // Tiếp tục phân tích
    animationRef.current = requestAnimationFrame(analyzeAudio);
  };

  const startAnalysis = () => {
    analyzeAudio();
  };

  const stopAnalysis = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
  };

  // Cleanup khi component unmount
  useEffect(() => {
    return () => {
      stopMicrophoneAnalysis();
      stopAnalysis();
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Setup canvas khi component mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = 800;
      canvas.height = 200;
    }
  }, []);

  const handleFileChange = (event) => {
    const file = event.target.files[0];
    if (file) {
      setAudioFile(file);
      playAudioFile(file);
    }
  };

  const togglePlayPause = () => {
    if (audioElementRef.current) {
      if (isPlaying) {
        audioElementRef.current.pause();
        stopAnalysis();
        setIsPlaying(false);
      } else {
        audioElementRef.current.play();
        startAnalysis();
        setIsPlaying(true);
      }
    }
  };

  return (
    <div className="p-6 text-white flex flex-col h-screen gap-4">
      <div className="flex justify-between items-center">
        {/* Controls */}
        <div className="flex justify-center items-center gap-1.5">
          {/* Microphone */}
          <Button
            onClick={
              isRecording ? stopMicrophoneAnalysis : startMicrophoneAnalysis
            }
            className={`flex items-center gap-2 ${
              isRecording
                ? "bg-red-600 hover:bg-red-700"
                : "bg-purple-600 hover:bg-purple-700"
            } text-white`}
          >
            {isRecording ? <MicOff /> : <Mic />}
            {isRecording ? "Recording" : "Record"}
          </Button>

          <Button
            size="icon"
            className="bg-gray-700 hover:bg-gray-800"
            onClick={() => fileInputRef.current.click()}
          >
            <FolderOpen />
          </Button>

          {/* File Upload */}
          <div className="flex gap-2 items-center">
            <Input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {audioFile && (
              <Button
                size="icon"
                onClick={togglePlayPause}
                className="bg-gray-700 hover:bg-gray-800 text-white"
              >
                {isPlaying ? <Pause /> : <Play />}
              </Button>
            )}
          </div>
        </div>

        {/* Visualizer Mode Toggle */}
        <div className="flex justify-center">
          <div className="flex bg-gray-800 rounded-lg p-1">
            <Button
              onClick={() => setVisualizerMode("bars")}
              className={`rounded-r-none ${
                visualizerMode === "bars"
                  ? "bg-purple-600 text-white hover:bg-purple-600"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Frequency Bars
            </Button>
            <Button
              onClick={() => setVisualizerMode("waveform")}
              className={`rounded-l-none ${
                visualizerMode === "waveform"
                  ? "bg-purple-600 text-white hover:bg-purple-600"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              Waveform
            </Button>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-between items-center h-full flex-1 gap-6">
        {/* Audio Visualizer */}
        <div className="bg-black rounded-lg p-4 w-full flex-1">
          <canvas
            ref={canvasRef}
            className="w-full h-full border border-gray-700 rounded"
            style={{ backgroundColor: "#000" }}
          />
        </div>

        {/* RGB Display */}
        <div className="bg-gray-800 p-6 w-full rounded-lg">
          {/* RGB Hex Value */}
          <div className="text-xl font-mono block mx-auto w-full text-center pb-3">
            #{rgbValues.r.toString(16).padStart(2, "0")}
            {rgbValues.g.toString(16).padStart(2, "0")}
            {rgbValues.b.toString(16).padStart(2, "0")}
          </div>
          {/* Color Preview */}
          <div
            className="w-full h-24 rounded-lg mb-4 shadow-md border-2 border-gray-600"
            style={{
              backgroundColor: `rgb(${rgbValues.r}, ${rgbValues.g}, ${rgbValues.b})`,
            }}
          ></div>

          {/* RGB Values */}
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center bg-gray-700 p-4 rounded">
              <div className="text-red-400 font-bold text-xl">Red</div>
              <div className="text-3xl font-mono font-bold">{rgbValues.r}</div>
              <div className="text-sm text-gray-400">Bass/Low</div>
            </div>
            <div className="text-center bg-gray-700 p-4 rounded">
              <div className="text-green-400 font-bold text-xl">Green</div>
              <div className="text-3xl font-mono font-bold">{rgbValues.g}</div>
              <div className="text-sm text-gray-400">Mid</div>
            </div>
            <div className="text-center bg-gray-700 p-4 rounded">
              <div className="text-blue-400 font-bold text-xl">Blue</div>
              <div className="text-3xl font-mono font-bold">{rgbValues.b}</div>
              <div className="text-sm text-gray-400">Treble/High</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AudioRGBAnalyzer;
