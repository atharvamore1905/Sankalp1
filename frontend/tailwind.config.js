/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif"
        ],
        display: [
          "Spectral",
          "Iowan Old Style",
          "Palatino Linotype",
          "Georgia",
          "serif"
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace"
        ]
      },
      borderRadius: {
        xl: "1rem",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)"
      },
      colors: {
        teal: {
          900: "#073E40",
          800: "#08494C",
          700: "#0A5C60",
          600: "#0D7377",
          500: "#149196",
          200: "#B7D3CE",
          100: "#DCE9E6",
          50: "#F0F6F5"
        },
        navy: {
          950: "#010B18",
          900: "#021227",
          800: "#0B203B",
          700: "#112847",
          600: "#1C3A63",
          100: "#E8EEF5",
          50: "#F4F7FA"
        },
        ivory: {
          50: "#F5F2EA",
          100: "#FAF8F3",
          200: "#EAE5D9"
        },
        ink: {
          900: "#021227",
          700: "#2E3B3F",
          500: "#667477",
          300: "#9AA5A7"
        },
        subtle: {
          border: "#E1E5E2",
          strong: "#CBD2CE"
        },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))"
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))"
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))"
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))"
        }
      },
      boxShadow: {
        "soft": "0 1px 3px rgba(2, 18, 39, 0.05), 0 1px 2px rgba(2, 18, 39, 0.03)",
        "card": "0 4px 16px -2px rgba(2, 18, 39, 0.06), 0 1px 3px rgba(2, 18, 39, 0.04)",
        "elevated": "0 12px 32px -6px rgba(2, 18, 39, 0.14), 0 2px 6px rgba(2, 18, 39, 0.05)"
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" }
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" }
        }
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out"
      }
    }
  },
  plugins: [require("tailwindcss-animate")]
};
