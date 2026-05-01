import { Link } from "react-router";
import { Home, ArrowLeft } from "lucide-react";
import { Button } from "../components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#F6F4EC] flex items-center justify-center p-4">
      <div className="text-center max-w-md">
        <div className="mb-8">
          <div className="w-32 h-32 mx-auto rounded-full bg-gradient-to-br from-[#F4A024] to-[#8B0000] flex items-center justify-center mb-6">
            <svg
              className="w-20 h-20 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <h1 className="text-6xl text-[#8B0000] mb-4">404</h1>
          <h2 className="text-2xl text-gray-800 mb-2">Page Not Found</h2>
          <p className="text-gray-600 leading-relaxed">
            The page you are looking for doesn't exist or has been moved. Please
            check the URL or return to the homepage.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link to="/">
            <Button className="bg-[#F4A024] hover:bg-[#d88e1f] text-white px-8 py-6 rounded-xl">
              <Home size={20} className="mr-2" />
              Go to Homepage
            </Button>
          </Link>
          <Button
            onClick={() => window.history.back()}
            className="bg-white hover:bg-gray-100 text-gray-800 border border-gray-300 px-8 py-6 rounded-xl"
          >
            <ArrowLeft size={20} className="mr-2" />
            Go Back
          </Button>
        </div>

        <div className="mt-12 p-6 bg-white rounded-2xl shadow-lg">
          <p className="text-sm text-gray-600 mb-2">Need help?</p>
          <p className="text-[#F4A024]">
            <a href="mailto:info@dharmaprabha.org">Contact us at info@dharmaprabha.org</a>
          </p>
        </div>
      </div>
    </div>
  );
}
