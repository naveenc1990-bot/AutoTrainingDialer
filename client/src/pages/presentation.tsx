import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  ChevronLeft, 
  ChevronRight, 
  Phone, 
  Clock, 
  Users, 
  BarChart3, 
  CheckCircle2, 
  Calendar,
  MessageSquare,
  Mail,
  Zap,
  Target,
  TrendingUp,
  Shield,
  Maximize2,
  Minimize2
} from "lucide-react";

const slides = [
  {
    id: 1,
    type: "title" as const,
    title: "Azuga Automated IVR Dialer",
    subtitle: "Intelligent Voice Response System for Training & Customer Engagement",
    footer: "Developed by Alex Perez | Azuga Fleet Management"
  },
  {
    id: 2,
    type: "problem" as const,
    title: "The Challenge",
    problemPoints: [
      {
        icon: Phone,
        title: "Limited Dialpad Capabilities",
        description: "Current auto-dialer lacks IVR functionality for intelligent call routing"
      },
      {
        icon: Clock,
        title: "Manual Follow-Up Hours",
        description: "Significant time spent on manual customer callbacks and training scheduling"
      },
      {
        icon: Users,
        title: "Inconsistent Customer Experience",
        description: "No standardized process for training invitations and device management"
      }
    ]
  },
  {
    id: 3,
    type: "solution" as const,
    title: "The Solution",
    subtitle: "A Complete Automated IVR Dialer System",
    solutionPoints: [
      "Fully automated outbound calling with intelligent voice menus",
      "Self-service options for customers to schedule, decline, or request callbacks",
      "Automatic SMS and email notifications with booking links",
      "Real-time monitoring and comprehensive reporting",
      "Designed for 100-150 calls per day capacity"
    ]
  },
  {
    id: 4,
    type: "features" as const,
    title: "Key Features",
    features: [
      { icon: MessageSquare, title: "Voice & Touch Input", description: "Customers respond by speaking or pressing keys" },
      { icon: Calendar, title: "Automatic Scheduling", description: "Booking links sent instantly via SMS" },
      { icon: Mail, title: "Email Integration", description: "Automated confirmations and documents" },
      { icon: Clock, title: "Smart Callbacks", description: "System automatically calls back in 3 days" },
      { icon: Shield, title: "Do Not Call Respect", description: "Automatic opt-out management" },
      { icon: Zap, title: "Voicemail Detection", description: "Leaves messages when no answer" }
    ]
  },
  {
    id: 5,
    type: "campaigns" as const,
    title: "Campaign Types",
    campaigns: [
      {
        title: "Training Campaign",
        color: "bg-blue-500",
        options: [
          "Option 1: Schedule Training Now",
          "Option 2: Skip for Now", 
          "Option 3: Stop Receiving Calls",
          "Option 4: Call Me Back in 3 Days"
        ]
      },
      {
        title: "Device Recovery",
        color: "bg-orange-500",
        options: [
          "Option 1: Email Return Label",
          "Option 2: Already Shipped",
          "Option 3: Call Me Back Later",
          "Option 9: Do Not Call"
        ]
      },
      {
        title: "Sales & Demo",
        color: "bg-green-500",
        options: [
          "Option 1: Book Live Demo",
          "Option 2: Request Trial Device",
          "Option 3: Do Not Call"
        ]
      }
    ]
  },
  {
    id: 6,
    type: "automation" as const,
    title: "Intelligent Automation",
    automationItems: [
      {
        icon: Clock,
        title: "Timezone-Based Dialing",
        description: "Calls customers at appropriate local times (EST → CST → MST → PST)"
      },
      {
        icon: Calendar,
        title: "Automatic Callback Scheduling",
        description: "System automatically calls back customers after 3 working days"
      },
      {
        icon: Shield,
        title: "48-Hour Cooldown",
        description: "Prevents over-calling customers who already scheduled training"
      },
      {
        icon: Users,
        title: "Smart Contact Management",
        description: "Handles duplicates, opt-outs, and contact preferences automatically"
      }
    ]
  },
  {
    id: 7,
    type: "dashboard" as const,
    title: "Monitoring & Reporting",
    dashboardItems: [
      { title: "Live Dashboard", description: "Real-time view of active calls and status" },
      { title: "Call Reports", description: "Detailed breakdown of outcomes by campaign" },
      { title: "Analytics", description: "Acceptance rates, call volumes, and trends" },
      { title: "Export Tools", description: "Download reports for further analysis" }
    ]
  },
  {
    id: 8,
    type: "benefits" as const,
    title: "Business Benefits",
    benefits: [
      {
        icon: Clock,
        title: "Hours Saved",
        description: "Eliminates manual calling and follow-up work"
      },
      {
        icon: TrendingUp,
        title: "Faster Scheduling",
        description: "Customers book training instantly via SMS links"
      },
      {
        icon: Target,
        title: "Better Engagement",
        description: "Consistent, professional customer experience"
      },
      {
        icon: BarChart3,
        title: "Scalable Operations",
        description: "Handle 100-150 calls daily without added staff"
      }
    ]
  },
  {
    id: 9,
    type: "comparison" as const,
    title: "Before vs After",
    before: [
      "Manual dialing each customer",
      "Tracking callbacks on spreadsheets",
      "Sending SMS/emails one by one",
      "No visibility into call outcomes",
      "Hours spent on follow-ups"
    ],
    after: [
      "Automated bulk calling",
      "System handles all callbacks",
      "Instant automated notifications",
      "Real-time dashboards and reports",
      "Focus on high-value activities"
    ]
  },
  {
    id: 10,
    type: "closing" as const,
    title: "Ready for Production",
    closingPoints: [
      "System fully built and tested",
      "Integrated with Twilio for reliable calling",
      "Supports all three campaign types",
      "Scalable for future growth",
      "Future: Microsoft Outlook calendar integration"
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
              <Phone className="w-24 h-24 text-primary mx-auto mb-6" />
            </div>
            <h1 className="text-5xl font-bold text-foreground mb-4">{slide.title}</h1>
            <p className="text-2xl text-muted-foreground mb-12">{slide.subtitle}</p>
            <p className="text-lg text-muted-foreground">{slide.footer}</p>
          </div>
        );

      case "problem":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-problem">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 flex flex-col justify-center gap-8">
              {slide.problemPoints?.map((point, idx) => (
                <div key={idx} className="flex items-start gap-6 bg-destructive/10 rounded-xl p-6">
                  <div className="bg-destructive/20 p-4 rounded-full">
                    <point.icon className="w-8 h-8 text-destructive" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-semibold text-foreground mb-2">{point.title}</h3>
                    <p className="text-xl text-muted-foreground">{point.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "solution":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-solution">
            <h2 className="text-4xl font-bold text-foreground mb-4 text-center">{slide.title}</h2>
            <p className="text-2xl text-muted-foreground mb-12 text-center">{slide.subtitle}</p>
            <div className="flex-1 flex flex-col justify-center gap-6">
              {slide.solutionPoints?.map((point, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <CheckCircle2 className="w-8 h-8 text-green-500 flex-shrink-0" />
                  <p className="text-xl text-foreground">{point}</p>
                </div>
              ))}
            </div>
          </div>
        );

      case "features":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-features">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-2 gap-6">
              {slide.features?.map((feature, idx) => (
                <div key={idx} className="bg-card border rounded-xl p-6 flex items-start gap-4">
                  <div className="bg-primary/10 p-3 rounded-lg">
                    <feature.icon className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-foreground mb-1">{feature.title}</h3>
                    <p className="text-muted-foreground">{feature.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "campaigns":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-campaigns">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-3 gap-6">
              {slide.campaigns?.map((campaign, idx) => (
                <div key={idx} className="bg-card border rounded-xl overflow-hidden">
                  <div className={`${campaign.color} text-white p-4`}>
                    <h3 className="text-xl font-semibold text-center">{campaign.title}</h3>
                  </div>
                  <div className="p-4">
                    <ul className="space-y-3">
                      {campaign.options.map((option, optIdx) => (
                        <li key={optIdx} className="flex items-start gap-2 text-foreground">
                          <CheckCircle2 className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                          <span>{option}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "automation":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-automation">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-2 gap-8">
              {slide.automationItems?.map((item, idx) => (
                <div key={idx} className="bg-card border rounded-xl p-6 flex items-start gap-4">
                  <div className="bg-primary/10 p-4 rounded-full">
                    <item.icon className="w-8 h-8 text-primary" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-foreground mb-2">{item.title}</h3>
                    <p className="text-muted-foreground">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "dashboard":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-dashboard">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-2 gap-8">
              {slide.dashboardItems?.map((item, idx) => (
                <Card key={idx} className="p-6">
                  <CardContent className="p-0">
                    <div className="flex items-center gap-4 mb-4">
                      <BarChart3 className="w-10 h-10 text-primary" />
                      <h3 className="text-2xl font-semibold text-foreground">{item.title}</h3>
                    </div>
                    <p className="text-xl text-muted-foreground">{item.description}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );

      case "benefits":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-benefits">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-2 gap-8">
              {slide.benefits?.map((benefit, idx) => (
                <div key={idx} className="bg-green-500/10 border border-green-500/20 rounded-xl p-6 flex items-start gap-4">
                  <div className="bg-green-500/20 p-4 rounded-full">
                    <benefit.icon className="w-8 h-8 text-green-600" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-foreground mb-2">{benefit.title}</h3>
                    <p className="text-muted-foreground">{benefit.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case "comparison":
        return (
          <div className="flex flex-col h-full px-12 py-8" data-testid="slide-comparison">
            <h2 className="text-4xl font-bold text-foreground mb-12 text-center">{slide.title}</h2>
            <div className="flex-1 grid grid-cols-2 gap-8">
              <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-6">
                <h3 className="text-2xl font-semibold text-destructive mb-6 text-center">Before</h3>
                <ul className="space-y-4">
                  {slide.before?.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-lg text-foreground">
                      <div className="w-2 h-2 rounded-full bg-destructive" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-6">
                <h3 className="text-2xl font-semibold text-green-600 mb-6 text-center">After</h3>
                <ul className="space-y-4">
                  {slide.after?.map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-lg text-foreground">
                      <CheckCircle2 className="w-5 h-5 text-green-500" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        );

      case "closing":
        return (
          <div className="flex flex-col items-center justify-center h-full text-center px-12" data-testid="slide-closing">
            <h2 className="text-4xl font-bold text-foreground mb-12">{slide.title}</h2>
            <div className="space-y-4 mb-12">
              {slide.closingPoints?.map((point, idx) => (
                <div key={idx} className="flex items-center justify-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-green-500" />
                  <p className="text-xl text-foreground">{point}</p>
                </div>
              ))}
            </div>
            <div className="mt-8">
              <Phone className="w-16 h-16 text-primary mx-auto mb-4" />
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
        <div className="w-full max-w-6xl aspect-video bg-card border rounded-2xl shadow-lg overflow-hidden relative">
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
