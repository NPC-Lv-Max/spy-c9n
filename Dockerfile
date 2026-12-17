FROM node:24-alpine
WORKDIR /game
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && mkdir -p /game/.data && chown node:node /game/.data
COPY --chown=node:node *.cjs *.js *.css play.html ./
COPY --chown=node:node assets ./assets
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 DATA_DIR=/game/.data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.cjs"]
