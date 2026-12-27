import { useEffect, useRef } from "react";

export default function Waveform({ analyser }: { analyser: AnalyserNode | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const g = canvas.getContext("2d");
    if (!g) return;
    let frame = 0;
    const data = new Uint8Array(analyser?.fftSize ?? 2);
    const draw = () => {
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.strokeStyle = "#60a5fa";
      g.lineWidth = 2;
      g.beginPath();
      if (analyser) {
        analyser.getByteTimeDomainData(data);
        data.forEach((v, i) => g.lineTo((i / data.length) * canvas.width, (v / 255) * canvas.height));
        frame = requestAnimationFrame(draw);
      } else {
        g.moveTo(0, canvas.height / 2);
        g.lineTo(canvas.width, canvas.height / 2);
      }
      g.stroke();
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [analyser]);
  return <canvas ref={ref} width={800} height={80} aria-label="Audio waveform" className="h-20 w-full" />;
}
