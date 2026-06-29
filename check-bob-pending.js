
import axios from 'axios';

const API_URL = 'http://localhost:8080/api';

async function checkBobPending() {
    console.log('Checking pending transfers for Bob...');
    try {
        const response = await axios.get(`${API_URL}/user/transfer/pending/bob`);
        console.log('Response Status:', response.status);
        console.log('Full Response Data:', JSON.stringify(response.data, null, 2));
        console.log('Pending Transfers:', response.data.transfers ? response.data.transfers.length : 'N/A');
        if (response.data.transfers) {
            response.data.transfers.forEach(t => {
                console.log(`- From: ${t.sender}, File: ${t.originalName}, Status: ${t.status}`);
            });
        }
    } catch (error) {
        console.error('Error:', error.message);
    }
}

checkBobPending();
