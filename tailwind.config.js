/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  // Only scan src/ - other paths don't exist in this project
  // Exclude generated files, test files, and non-component files to reduce scanning scope
  content: [
    "./src/**/*.{ts,tsx}",
    // Exclusions for faster scanning
    "!./src/**/*.generated.{ts,tsx}",
    "!./src/**/*.test.{ts,tsx}",
    "!./src/**/*.d.ts",
    "./index.html",
  ],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        os: "var(--os-metrics-radius)",
      },
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        // OS Theme colors
        os: {
          window: {
            bg: "var(--os-color-window-bg)",
            border: "var(--os-color-window-border)",
          },
          menubar: {
            bg: "var(--os-color-menubar-bg)",
            border: "var(--os-color-menubar-border)",
            text: "var(--os-color-menubar-text)",
          },
          titlebar: {
            active: {
              bg: "var(--os-color-titlebar-active-bg)",
              text: "var(--os-color-titlebar-text)",
            },
            inactive: {
              bg: "var(--os-color-titlebar-inactive-bg)",
              text: "var(--os-color-titlebar-text-inactive)",
            },
          },
          button: {
            face: "var(--os-color-button-face)",
            highlight: "var(--os-color-button-highlight)",
            shadow: "var(--os-color-button-shadow)",
            activeFace: "var(--os-color-button-active-face)",
          },
          selection: {
            bg: "var(--os-color-selection-bg)",
            text: "var(--os-color-selection-text)",
          },
          link: "var(--os-color-link)",
          text: {
            primary: "var(--os-color-text-primary)",
            secondary: "var(--os-color-text-secondary)",
            disabled: "var(--os-color-text-disabled)",
          },
          panel: {
            bg: "var(--os-color-panel-bg)",
          },
          separator: "var(--os-color-separator)",
          input: {
            bg: "var(--os-color-input-bg)",
            border: "var(--os-color-input-border)",
            focusBorder: "var(--os-color-input-focus-border)",
            focusRing: "var(--os-color-input-focus-ring)",
          },
          sidebar: {
            border: "var(--os-color-sidebar-border)",
          },
          switch: {
            track: "var(--os-color-switch-track)",
            trackChecked: "var(--os-color-switch-track-checked)",
          },
        },
      },
      boxShadow: {
        "os-window": "var(--os-window-shadow)",
      },
      borderWidth: {
        os: "var(--os-metrics-border-width)",
      },
      borderColor: {
        "os-window": "var(--os-color-window-border)",
        "os-menubar": "var(--os-color-menubar-border)",
      },
      height: {
        "os-titlebar": "var(--os-metrics-titlebar-height)",
        "os-menubar": "var(--os-metrics-menubar-height)",
      },
      fontFamily: {
        "os-ui": "var(--os-font-ui)",
        "os-mono": "var(--os-font-mono)",
      },
      zIndex: {
        base: "var(--z-base)",
        sticky: "var(--z-sticky)",
        dialog: "var(--z-dialog)",
        screensaver: "var(--z-screensaver)",
        fullscreen: "var(--z-fullscreen)",
        "expose-backdrop": "var(--z-expose-backdrop)",
        expose: "var(--z-expose)",
        menubar: "var(--z-menubar)",
        "menubar-expose": "var(--z-menubar-expose)",
        dropdown: "var(--z-dropdown)",
        submenu: "var(--z-submenu)",
        "spotlight-backdrop": "var(--z-spotlight-backdrop)",
        spotlight: "var(--z-spotlight)",
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    function ({ addBase }) {
      addBase({
        img: {
          "image-rendering": "pixelated",
        },
      });
    },
  ],
  corePlugins: {
    preflight: true,
  },
};
