FROM node:20-alpine
WORKDIR /usr/src/app

# Install dependencies
COPY package.json ./
RUN npm install --production

# Copy app
COPY . .

EXPOSE 3000
ENV PORT=3000
CMD ["npm", "start"]
