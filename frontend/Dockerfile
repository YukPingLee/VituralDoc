FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./

RUN npm install

COPY . .

RUN npm run build

EXPOSE 3000

CMD ["npm", "start"]

#   cd "/Users/yukpinglee/Desktop/Cloud_Enterprise_Knowledge_Assistant/frontend/"

# docker build -t virtualdoc-frontend .

# docker run -p 3000:3000 virtualdoc-frontend