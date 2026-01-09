import { useState } from "react";
import { Button } from "@/components/ui/button";
import { 
  ChevronLeft, 
  ChevronRight, 
  Phone, 
  Clock, 
  Users, 
  CheckCircle2, 
  Maximize2,
  Minimize2
} from "lucide-react";

const slides = [
  {
    id: 1,
    type: "title" as const,
    title: "Training Custom Made Dialer",
    subtitle: "Intelligent Voice Response System for Training & Customer Engagement",
    footer: "Developed by Alex Perez | Azuga Fleet Management"
  },
  {
    id: 2,
    type: "problem" as const,
    title: "Why We Built This",
    problemPoints: [
      {
        icon: Phone,
        title: "Dialpad Limitation",
        description: "Current auto-dialer has no IVR capability for intelligent call routing"
      },
      {
        icon: Clock,
        title: "Manual Hours",
        description: "Too much time spent on manual calling and follow-up scheduling"
      },
      {
        icon: Users,
        title: "Customer Experience",
        description: "Need for consistent, professional automated communication"
      }
    ]
  },
  {
    id: 3,
    type: "features" as const,
    title: "What It Does",
    featuresList: [
      "Automated bulk calling with intelligent voice menus",
      "Three campaign types: Training, Device Recovery, Sales & Demo",
      "Customers can schedule, decline, or request callbacks by voice or keypad",
      "Automatic SMS/email with booking links and documents",
      "Smart 48-hour cooldown and automatic 3-day callbacks",
      "Timezone-based dialing (EST → CST → MST → PST)",
      "Real-time monitoring dashboard and call reports",
      "Handles 100-150 calls per day"
    ]
  },
  {
    id: 4,
    type: "closing" as const,
    title: "Ready for Production",
    closingPoints: [
      "System fully built and tested",
      "Integrated with reliable cloud telephony",
      "Reduces manual work significantly",
      "Scalable for future growth"
    ],
    footer: "Developed by Alex Perez | Azuga Fleet Management"
  }
];

export default function Presentation() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const goNext = () => {
    if (currentSlide < slides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  const goPrev = () => {
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const slide = slides[currentSlide];

  const renderSlide = () => {
    switch (slide.type) {
      case "title":
        return (
          <div className="flex flex-col items-center justify-center h-full text-center px-8" data-testid="slide-title">
            <div className="mb-8">
              <Phone className="w-20 h-20 text-primary mx-auto mb-6" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-foreground mb-4">{slide.title}</h1>
            <p className="text-xl md:text-2xl text-muted-foreground mb-12">{slide.subtitle}</p>
            <p className="text-lg text-muted-foreground">{slide.footer}</p>
          </div>
        );

      case "problem":
        return (
          <div className="flex flex-col h-full px-8 md:px-12 py-6" data-testid="slide-problem">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-8 text-center">{slide.title}</h2>
            <div className="flex-1 flex flex-col justify-center gap-6">
              {slide.problemPoints?.map((point, idx) => (
                <div key={idx} className="flex items-start gap-4 bg-destructive/10 rounded-xl p-5">
                  <div className="bg-destructive/20 p-3 rounded-full flex-shrink-0">
                    <point.icon className="w-6 h-6 text-destructive" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-foreground mb-1">{point.title}</h3>
                    <p className="text-muted-foreground">{point.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "features":
        return (
          <div className="flex flex-col h-full px-8 md:px-12 py-6" data-testid="slide-features">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-8 text-center">{slide.title}</h2>
            <div className="flex-1 flex flex-col justify-center">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {slide.featuresList?.map((feature, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                    <p className="text-foreground">{feature}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case "closing":
        return (
          <div className="flex flex-col items-center justify-center h-full text-center px-8" data-testid="slide-closing">
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-10">{slide.title}</h2>
            <div className="space-y-4 mb-10">
              {slide.closingPoints?.map((point, idx) => (
                <div key={idx} className="flex items-center justify-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-green-500" />
                  <p className="text-xl text-foreground">{point}</p>
                </div>
              ))}
            </div>
            <div className="mt-6">
              <Phone className="w-14 h-14 text-primary mx-auto mb-4" />
              <p className="text-lg text-muted-foreground">{slide.footer}</p>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="h-screen bg-background flex flex-col">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-5xl aspect-video bg-card border rounded-2xl shadow-lg overflow-hidden relative">
          {renderSlide()}
        </div>
      </div>
      
      <div className="flex items-center justify-center gap-4 p-4 bg-card border-t">
        <Button 
          variant="outline" 
          size="icon"
          onClick={goPrev}
          disabled={currentSlide === 0}
          data-testid="button-prev-slide"
        >
          <ChevronLeft className="w-5 h-5" />
        </Button>
        
        <div className="flex items-center gap-2">
          {slides.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentSlide(idx)}
              className={`w-3 h-3 rounded-full transition-colors ${
                idx === currentSlide ? "bg-primary" : "bg-muted hover:bg-muted-foreground/50"
              }`}
              data-testid={`button-slide-${idx}`}
            />
          ))}
        </div>
        
        <Button 
          variant="outline" 
          size="icon"
          onClick={goNext}
          disabled={currentSlide === slides.length - 1}
          data-testid="button-next-slide"
        >
          <ChevronRight className="w-5 h-5" />
        </Button>

        <div className="ml-4">
          <Button 
            variant="ghost" 
            size="icon"
            onClick={toggleFullscreen}
            data-testid="button-fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-5 h-5" /> : <Maximize2 className="w-5 h-5" />}
          </Button>
        </div>

        <span className="text-sm text-muted-foreground ml-4">
          Slide {currentSlide + 1} of {slides.length}
        </span>
      </div>
    </div>
  );
}
