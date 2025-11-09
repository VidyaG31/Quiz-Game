import React, { useState, useEffect } from 'react';
import './App.css';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import io from 'socket.io-client';

const socket = io("ws://localhost:5000");

function App() {
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [info, setInfo] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState([]);
  const [answered, setAnswered] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [totalTime, setTotalTime] = useState(10);
  const [scores, setScores] = useState([]);
  const [winner, setWinner] = useState('');
  const [selectedAnswerIndex, setSelectedAnswerIndex] = useState(null);
  const [correctAnswerIndex, setCorrectAnswerIndex] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name && room) {
      setInfo(true);
      socket.emit('joinRoom', room, name);
    }
  };

  // ⏱ Single timer effect
  useEffect(() => {
    if (seconds <= 0) return;
    const interval = setInterval(() => {
      setSeconds(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [question]); // start timer only when question changes

  // 🔔 Socket listeners
  useEffect(() => {
    socket.on('message', (message) => {
      toast.info(message, { position: "top-right", autoClose: 2000 });
    });

    socket.on('newQuestion', (data) => {
      setQuestion(data.question);
      setOptions(data.answers);
      setAnswered(false);
      setSelectedAnswerIndex(null);
      setCorrectAnswerIndex(null);
      setSeconds(Math.floor(data.timer));
      setTotalTime(Math.floor(data.timer));
    });

    socket.on('answerResult', (data) => {
      setScores(data.scores);
      setCorrectAnswerIndex(data.correctAnswer);
      if (data.isCorrect) {
        toast.success(`✅ ${data.playerName} got it right!`, {
          position: "bottom-center",
          autoClose: 2000,
        });
      } else if (data.playerName === "Time's up!") {
        toast.warn("⏰ Time's up!", { position: "bottom-center", autoClose: 2000 });
      }
    });

    socket.on('gameOver', (data) => {
      setWinner(data.winner);
      setScores(data.leaderboard);
    });

    return () => {
      socket.off('message');
      socket.off('newQuestion');
      socket.off('answerResult');
      socket.off('gameOver');
    };
  }, []);

  const handleAnswer = (answerIndex) => {
    if (answered) return;
    setSelectedAnswerIndex(answerIndex);
    setAnswered(true);
    socket.emit('submitAnswer', room, answerIndex);
  };

  if (winner) {
    return (
      <div className="winner-screen">
        <h1>🏆 Winner: {winner}</h1>
        <h2>Leaderboard</h2>
        <div className="leaderboard">
          {scores.sort((a, b) => b.score - a.score).map((p, i) => (
            <div key={i} className="leaderboard-item">
              <span className="rank">#{i + 1}</span>
              <span className="name">{p.name}</span>
              <span className="score">{p.score.toFixed(1)} pts</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      {!info ? (
        <div className="join-div">
          <h1 className="title">QuizClash 💡</h1>
          <form onSubmit={handleSubmit}>
            <input required placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} />
            <input required placeholder="Enter room no" value={room} onChange={(e) => setRoom(e.target.value)} />
            <button type="submit" className="join-btn">JOIN</button>
          </form>
        </div>
      ) : (
        <div className="quiz-container">
          <ToastContainer />
          {question ? (
            <div className="quiz-div">
              <div className="timer">
                <div className="timer-text">⏱️ {seconds}s</div>
                <div
                  className="progress-bar"
                  style={{ width: `${(seconds / totalTime) * 100}%` }}
                ></div>
              </div>
              <p className="question-text">{question}</p>
              <ul className="options-list">
                {options.map((answer, index) => (
                  <li key={index}>
                    <button
                      className={`options
                        ${selectedAnswerIndex === index ? 'selected' : ''}
                        ${correctAnswerIndex === index ? 'correct' : ''}
                      `}
                      onClick={() => handleAnswer(index)}
                      disabled={answered}
                    >
                      {answer}
                    </button>
                  </li>
                ))}
              </ul>
              <div className="scoreboard">
                {scores.map((player, i) => (
                  <p key={i}>{player.name}: {player.score}</p>
                ))}
              </div>
            </div>
          ) : (
            <p>Waiting for quiz to start...</p>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
