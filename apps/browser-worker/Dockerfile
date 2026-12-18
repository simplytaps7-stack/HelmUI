FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
COPY package.json tsconfig.json ./
COPY src ./src
RUN npm install && npm run build
ENV PORT=8790
ENV DATA_DIR=/data/browser-profiles
ENV HEADLESS=true
EXPOSE 8790
CMD ["sh", "-c", "if [ \"${HEADLESS:-true}\" = \"false\" ]; then rm -f /tmp/.X99-lock /tmp/.X11-unix/X99 2>/dev/null; Xvfb :99 -screen 0 1280x800x24 -nolisten tcp & export DISPLAY=:99; fi; exec node dist/index.js"]
