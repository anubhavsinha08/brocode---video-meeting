let IS_PROD = true;
const server = IS_PROD ?
    "https://brocode-backend.onrender.com" :

    "http://localhost:8000"


export default server;